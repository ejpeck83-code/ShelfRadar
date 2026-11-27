// The scenery kit. Each prop is built from real craft parts and answers: what is it made of, how
// was it put together, what does it look like from the side. A prop returns
//   { b: Builder (merged by material), lights: [practical lights, local], extra: [unique meshes] }
import * as THREE from 'three';
import { Builder, T, cutPath, rect, cylGeo, sphereGeo, boxGeo, lumpyGeo, paperTier, stickGeo, tubeGeo, latheGeo, batting, tape } from '../craft/kit.js';
import { PAL } from '../craft/materials.js';
import { signTexture, clockTexture } from '../craft/textures.js';

const pick = (rnd, a) => a[(rnd() * a.length) | 0];
const GREENS = ['#3f8063', '#357556', '#4c8a68', '#2f6b55', '#46806a'];
const STICK = (b, len, w, t, key, m) => b.add(stickGeo(len, w, t), key, m);
// a stick standing in a vertical plane, broad face to the viewer: length along the plane's x
const upright = (x, y, z, ry, tilt) => T(x, y, z, Math.PI / 2, ry, tilt, 1, 1, 1, 'YZX');

// ---------- trees ----------

// Layers of cut construction paper on a dowel, cotton snow on the tiers
export function paperPine(rnd, H = 20) {
  const b = new Builder(), green = pick(rnd, GREENS), tiers = 5 + ((rnd() * 3) | 0);
  const trunk = H * 0.16;
  b.add(cylGeo(0.32, 0.42, H * 0.8, 8), 'wood:raw', T(0, H * 0.4 - 0.4, 0));
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), r = H * 0.36 * (1 - t * 0.8), y = trunk + t * (H * 0.86 - trunk) + r * 0.42;
    const tier = paperTier(r, 9 + ((rnd() * 4) | 0), 0.6, 0.16, r * 0.42, rnd);
    b.add(tier.face, 'paper:' + green, T(0, y, 0)); b.add(tier.edge, 'paper:' + green, T(0, y, 0));
    const tufts = 1;
    for (let k = 0; k < tufts; k++) {
      const a = rnd() * 6.28, d = i === tiers - 1 ? 0 : r * (0.25 + rnd() * 0.25);
      b.add(lumpyGeo(r * 0.16 + 0.35, 1, rnd() * 9, 0.4, 0.55, 1.6, -0.25), 'cotton', T(Math.cos(a) * d, y - r * 0.42 * Math.pow(d / r, 1.5) + 0.12, Math.sin(a) * d));
    }
  }
  return { b, lights: [] };
}

// Two flat cardstock tree silhouettes slotted together (the background trees)
export function slottedTree(rnd, H = 26) {
  const b = new Builder(), green = pick(rnd, GREENS), w = H * 0.62, pts = [];
  const levels = 4;
  pts.push([-0.7, 0], [0.7, 0], [0.7, H * 0.12]);
  for (let i = 0; i < levels; i++) {                     // right side zig-zag going up
    const t0 = i / levels, y0 = H * 0.12 + t0 * H * 0.84, hw = (w / 2) * (1 - t0 * 0.78);
    pts.push([hw, y0], [hw * 0.45, y0 + H * 0.2]);
  }
  pts.push([0, H]);
  const right = pts.slice(2).reverse().map(([x, y]) => [-x, y]);
  const outline = [...pts, ...right.slice(1)];
  const shape = cutPath(outline, rnd, 0.06, 1.6);
  for (const ry of [0, Math.PI / 2]) b.card(shape, 0.6, 'card:' + green, T(0, 0, 0, 0, ry, 0));
  tape(b, T(0, 1.4, 0.36, 0, 0, 0.05), 3.2, 1.2);
  tape(b, T(0.36, 1.1, 0, 0, Math.PI / 2, -0.04), 3.2, 1.2);
  b.add(lumpyGeo(1.1, 1, rnd() * 9, 0.35, 0.6, 1.6, -0.3), 'cotton', T(0, H - 0.6, 0));
  return { b, lights: [] };
}

// ---------- small props ----------

// A painted dowel lamp post on a bottle-cap base, a bead bulb in a little paper lantern
export function lampPost(rnd, H = 13, color = PAL.lantern) {
  const b = new Builder();
  b.add(cylGeo(0.26, 0.3, H, 8), 'wood:#24262c', T(0, H / 2, 0));
  b.add(cylGeo(1.05, 1.05, 0.5, 22), 'metal:#9d3a35', T(0, 0.25, 0));          // the bottle cap
  b.add(cylGeo(0.75, 0.75, 0.12, 18), 'metal:#c8b07a', T(0, 0.52, 0));
  for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]]) b.add(boxGeo(0.14, 1.7, 0.14), 'wood:#24262c', T(dx, H + 0.85, dz));
  b.add(boxGeo(1.7, 0.18, 1.7), 'wood:#24262c', T(0, H + 0.05, 0));
  b.add(cylGeo(0.1, 1.35, 0.8, 4), 'card:#24262c', T(0, H + 2.05, 0, 0, Math.PI / 4, 0));
  b.add(sphereGeo(0.46, 12, 8), 'bulb:' + color, T(0, H + 0.95, 0));
  b.add(lumpyGeo(0.7, 1, rnd() * 9, 0.3, 0.5, 1.6, -0.2), 'cotton', T(0, H + 2.35, 0));
  return { b, lights: [{ p: [0, H + 0.95, 0], color, intensity: 1, dist: 75, prio: 1, flicker: 0.03 }] };
}

// A span of craft-stick fence (along x), snow on the top rail
export function fenceSpan(rnd, L = 10) {
  const b = new Builder();
  for (const x of [-L / 2, L / 2]) STICK(b, 6.6, 0.95, 0.2, 'wood:raw', upright(x, 2.8, 0, 0, Math.PI / 2 + (rnd() - 0.5) * 0.05));
  for (const y of [2.2, 4.6]) STICK(b, L + 1.4, 0.95, 0.2, 'wood:raw', T(0, y, 0.25, Math.PI / 2, 0, (rnd() - 0.5) * 0.03, 1, 1, 1, 'YZX'));
  batting(b, L + 1, 1.3, 0.9, rnd, T(0, 5.0, 0.25));
  return { b, lights: [] };
}

// A bank of stacked felt: scalloped pieces cut from white felt, each layer smaller
export function feltBank(rnd, L = 14, layers = 3, W = 5.5) {
  const b = new Builder();
  for (let k = 0; k < layers; k++) {
    const len = L * (1 - k * (0.75 / layers)), wd = W * (1 - k * (0.7 / layers)), pts = [], n = 22;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, scal = 1 + 0.12 * Math.sin(i * 2.7 + k) * (i % 2 ? 1 : -0.5);
      pts.push([Math.cos(a) * len * 0.5 * scal, Math.sin(a) * wd * 0.5 * scal]);
    }
    b.card(cutPath(pts, rnd, 0.15, 2), 0.6, 'snowfelt', T((rnd() - 0.5) * 1.5, 0.3 + k * 0.62, (rnd() - 0.5) * W * 0.12, -Math.PI / 2, rnd() * 0.2, 0), { edge: 'snowfelt' });
  }
  return { b, lights: [] };
}

// A drift of cotton batting
export function drift(rnd, L = 14) {
  const b = new Builder();
  for (let row = 0; row < 2; row++) batting(b, L * (1 - row * 0.35), 5 - row * 1.6, 2.6 - row * 0.8, rnd, T(0, 0.2 + row * 0.9, (row - 0.5) * 1.2, 0, rnd() * 0.3, 0));
  return { b, lights: [] };
}

// ---------- buildings ----------

// A window in a card wall: the hole is cut in the wall shape (so its corrugated edge shows);
// this adds the lit vellum behind it, a paper frame and cross bar, and a snowy sill.
function windowParts(b, x, y, w, h, z, side, lit, rnd, arch = false, th = 0.9) {
  const zi = z - side * (th + 0.2);
  const g = new THREE.PlaneGeometry(w + 0.6, h + 0.6 + (arch ? w / 2 : 0));
  if (side < 0) g.rotateY(Math.PI);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w + 0.6), uv.getY(i) * (h + 0.6));
  b.add(g, lit ? 'vellum:' + pick(rnd, ['#ffb85c', '#ffc46e', '#ffad52']) : 'card:#1c2233', T(x, y + h / 2 + (arch ? w / 4 : 0), zi));
  const zf = z + side * 0.25, fr = 'paper:#efe3c8';
  b.add(boxGeo(0.22, h, 0.12), fr, T(x, y + h / 2, zf));                                   // cross bar
  b.add(boxGeo(w, 0.22, 0.12), fr, T(x, y + h * 0.55, zf));
  for (const s of [-1, 1]) b.add(boxGeo(0.3, h + 0.3, 0.12), fr, T(x + s * (w / 2 + 0.15), y + h / 2, zf));
  b.add(boxGeo(w + 1.0, 0.35, 0.7), 'wood:#efe3c8', T(x, y - 0.15, z + side * 0.35));          // sill
  batting(b, w + 0.6, 0.8, 0.45, rnd, T(x, y + 0.12, z + side * 0.4));
  if (!arch) b.add(boxGeo(w + 0.5, 0.3, 0.12), fr, T(x, y + h + 0.15, zf));
}

// A cottage: four card walls (window holes cut), gable ends, a folded card roof with cotton snow,
// a paper-tube chimney, a paper door. Front faces -z. Origin: centre of the floor.
export function cottage(rnd, { w = 16, d = 12, h = 9, wall, roof, lit = true, pitch = 0.62, windows = 2, door = true, floors = 1 } = {}) {
  const b = new Builder(), lights = [];
  wall = wall || pick(rnd, ['#c4443d', '#efe0bd', '#5f7fb0', '#3f7a62', '#dba640', '#c96a45']);
  roof = roof || pick(rnd, ['#2e3440', '#5b2f2c', '#2f4a42', '#3c3a44']);
  const th = 0.9, rise = (d / 2) * Math.tan(pitch);
  const winW = 2.2, winH = 2.8, rows = floors, rowH = h / rows;
  const winPos = [];
  for (let r = 0; r < rows; r++) for (let i = 0; i < windows; i++) {
    const x = -w / 2 + (w * (i + 0.5)) / windows + (door && r === 0 && windows % 2 === 1 && i === (windows - 1) / 2 ? 0 : 0);
    winPos.push([x, r * rowH + rowH * 0.38]);
  }
  const doorX = door ? (windows % 2 === 0 ? 0 : w * 0.36) : null;
  for (const side of [-1, 1]) {                          // long walls (front -z, back +z)
    const holes = [];
    for (const [x, y] of winPos) {
      if (door && side < 0 && y < rowH && Math.abs(x - doorX) < 2.4) continue;
      holes.push(cutPath(rect(x - winW / 2, y, x + winW / 2, y + winH), rnd, 0.04, 1.0, THREE.Path));
    }
    const shape = cutPath(rect(-w / 2, 0, w / 2, h), rnd, 0.05, 1.5);
    shape.holes = holes;
    b.card(shape, th, 'card:' + wall, T(0, 0, (side * (d - th)) / 2), { bow: 0.12 });
    for (const [x, y] of winPos) {
      if (door && side < 0 && y < rowH && Math.abs(x - doorX) < 2.4) continue;
      const isLit = lit && rnd() < 0.85;
      windowParts(b, x, y, winW, winH, (side * d) / 2, side, isLit, rnd);
      if (isLit && side < 0 && !lights.length) lights.push({ p: [0, y + winH / 2, -d / 2 - 4], color: '#ffb35a', intensity: 0.55, dist: 45, prio: 0.6, flicker: 0.02 });
    }
  }
  for (const side of [-1, 1]) {                          // gable ends
    const shape = cutPath([[-d / 2, 0], [d / 2, 0], [d / 2, h], [0, h + rise], [-d / 2, h]], rnd, 0.05, 1.5);
    if (floors > 1 || w > 18) shape.holes = [cutPath(rect(-winW / 2, h * 0.45, winW / 2, h * 0.45 + winH), rnd, 0.04, 1.0, THREE.Path)];
    b.card(shape, th, 'card:' + wall, T((side * (w - th)) / 2, 0, 0, 0, Math.PI / 2, 0));
  }
  // the roof: two card panels folded over the ridge, overhanging
  const ov = 1.4, slope = Math.hypot(d / 2 + ov, (d / 2 + ov) * Math.tan(pitch)), L = w + ov * 2;
  for (const side of [-1, 1]) {
    const a = side < 0 ? -Math.PI / 2 - pitch : Math.PI / 2 + pitch;
    const m = T(0, h + rise + 0.25, 0, a, 0, 0);
    b.card(cutPath(rect(-L / 2, 0, L / 2, slope), rnd, 0.06, 1.6), 0.9, 'card:' + roof, m);
    tape(b, m.clone().multiply(T(0, 0.75, -side * 0.5)), L * 0.97, 1.4);          // masking tape along the ridge
    // cotton batting snow laid on it
    const c = new THREE.Vector3(0, slope * 0.5, -side * 0.8).applyMatrix4(m);   // on the outer face
    for (let row = 0; row < 2; row++) batting(b, L * 0.97, slope * 0.48, 0.9, rnd, T(c.x, c.y, c.z, side * pitch, 0, 0).multiply(T(0, 0, (row - 0.5) * slope * 0.42 * -side)));
  }
  // paper-tube chimney with a cotton cap
  const chx = w * 0.28 * (rnd() < 0.5 ? -1 : 1), chz = d * 0.2;
  b.add(cylGeo(0.85, 0.85, rise + 4.5, 14), 'paper:#8c3f36', T(chx, h + rise * 0.55 + 1.6, chz));
  b.add(cylGeo(1.05, 1.05, 0.5, 14), 'paper:#5c2a24', T(chx, h + rise * 0.55 + 3.9, chz));
  // the door: painted paper glued on, a bead for a knob, a felt wreath on bigger buildings
  if (door) {
    b.add(boxGeo(2.8, 5.0, 0.12), 'paper:' + pick(rnd, ['#5c3326', '#2f3f52', '#3d4a3c']), T(doorX, 2.5, -d / 2 - 0.08));
    b.add(sphereGeo(0.18, 8, 6), 'metal:#d3b46a', T(doorX + 0.9, 2.4, -d / 2 - 0.2));
    b.add(boxGeo(3.6, 0.3, 1.2), 'wood:#efe3c8', T(doorX, 5.15, -d / 2 - 0.5));
  }
  for (const sx of [-1, 1]) {                            // tape folded round the front corners
    const ty = h * (0.3 + rnd() * 0.4);
    tape(b, T(sx * (w / 2 - 0.9), ty, -d / 2 - 0.08, 0, 0, Math.PI / 2 + (rnd() - 0.5) * 0.2), 5, 1.4);
    tape(b, T(sx * (w / 2 + 0.08), ty, -d / 2 + 0.9, 0, Math.PI / 2, Math.PI / 2 + (rnd() - 0.5) * 0.2), 5, 1.4);
  }
  batting(b, w * 1.05, 3.2, 1.4, rnd, T(0, 0.2, -d / 2 - 1.4));
  return { b, lights, size: [w, d, h + rise] };
}

// A taller town house with a stepped gable (the North Pole city)
export function cityHouse(rnd, opts = {}) {
  const floors = 2 + ((rnd() * 2) | 0);
  return cottage(rnd, { w: 13 + rnd() * 7, d: 12, h: floors * 6.2, floors, windows: 2 + ((rnd() * 2) | 0), pitch: 0.85, ...opts });
}

// ---------- the station (the hero) ----------
// Painted card hall, tall arched windows (lit from inside), a canopy on craft-stick posts with a
// scalloped paper valance, a plank sign, a bottle-cap clock, a felt wreath, and the platform:
// a cardboard stack decked with craft sticks. Origin: platform edge at the track side (z=0),
// the hall stands back at +z, the platform runs along x.
// hall: false leaves out the hall, canopy, name board and string lights (an authored model stands
// there instead, see scenes/heroStation.js); the platform runs on under it, its lights stay.
export function station(rnd, { name = 'NORTH POLE EXPRESS', len = 170, hallX = 10, wall = '#c4443d', trim = '#efe3c8', pf = 0, hall: withHall = true } = {}) {
  const b = new Builder(), lights = [], extra = [];
  const W = 48, D = 18, H = 15, z0 = 21, th = 1.0, rise = 6.5;
  const hall = new Builder();
  // front wall (faces the track, -z), arched windows and a double door
  const holes = [], win = [];
  for (const x of [-18, -9, 9, 18]) win.push(x);
  for (const x of win) {
    const p = new THREE.Path();
    p.moveTo(x - 1.6, 3.6); p.lineTo(x + 1.6, 3.6); p.lineTo(x + 1.6, 9.2); p.absarc(x, 9.2, 1.6, 0, Math.PI, false); p.lineTo(x - 1.6, 3.6);
    holes.push(p);
  }
  const front = cutPath(rect(-W / 2, 0, W / 2, H), rnd, 0.05, 1.5);
  front.holes = holes;
  hall.card(front, th, 'card:' + wall, T(0, 0, -D / 2 + th / 2), { bow: 0.1 });
  const lift = withHall ? 0 : 2.2;                 // the authored hall stands on the platform
  for (const x of win) {
    windowParts(hall, x, 3.6, 3.2, 5.6, -D / 2, -1, true, rnd, true, th);
    lights.push({ p: [hallX + x, 6.5 + lift, z0 - D / 2 - 4], color: '#ffb35a', intensity: 0.35, dist: 34, prio: 0.8 });
  }
  const back = cutPath(rect(-W / 2, 0, W / 2, H), rnd, 0.05, 1.5);
  hall.card(back, th, 'card:' + wall, T(0, 0, D / 2 - th / 2));
  for (const s of [-1, 1]) hall.card(cutPath([[-D / 2, 0], [D / 2, 0], [D / 2, H], [0, H + rise], [-D / 2, H]], rnd, 0.05, 1.5), th, 'card:' + wall, T((s * W) / 2, 0, 0, 0, Math.PI / 2, 0));
  // roof, trim bands, the door
  const pitch = Math.atan(rise / (D / 2)), ov = 2, slope = Math.hypot(D / 2 + ov, (D / 2 + ov) * Math.tan(pitch)), L = W + 2 * ov;
  for (const side of [-1, 1]) {
    const a = side < 0 ? -Math.PI / 2 - pitch : Math.PI / 2 + pitch, m = T(0, H + rise + 0.3, 0, a, 0, 0);
    hall.card(cutPath(rect(-L / 2, 0, L / 2, slope), rnd, 0.06, 1.6), 1.0, 'card:#2d3644', m);
    for (let r = 1; r < 5; r++) hall.add(boxGeo(L, 0.6, 0.08), 'paper:#3a4556', m.clone().multiply(T(0, (slope * r) / 5, -side * 0.55)));   // paper shingle strips
    tape(hall, m.clone().multiply(T(0, 0.8, -side * 0.56)), L * 0.97, 1.5);
    const c = new THREE.Vector3(0, slope * 0.45, -side * 0.85).applyMatrix4(m);
    for (let row = 0; row < 3; row++) batting(hall, L * 0.97, slope * 0.36, 1.0, rnd, T(c.x, c.y, c.z, side * pitch, 0, 0).multiply(T(0, 0, (row - 1) * slope * 0.3 * -side)));
  }
  for (const sx of [-1, 1]) for (const ty of [4.5, 11]) {   // tape holding the corners square
    tape(hall, T(sx * (W / 2 - 1.3), ty + rnd(), -D / 2 - 0.45, 0, 0, Math.PI / 2 + (rnd() - 0.5) * 0.25), 5.5, 1.5);
  }
  for (const s of [-1, 1]) hall.add(boxGeo(2.3, 7, 0.14), 'paper:#4a2c22', T(s * 1.2, 3.5, -D / 2 - 0.3));
  hall.add(sphereGeo(0.22, 8, 6), 'metal:#d3b46a', T(0.5, 3.4, -D / 2 - 0.45));
  hall.add(sphereGeo(0.22, 8, 6), 'metal:#d3b46a', T(-0.5, 3.4, -D / 2 - 0.45));
  // felt wreath with a red bead bow over the door
  hall.add(new THREE.TorusGeometry(1.7, 0.55, 8, 20), 'felt:#2f5446', T(0, 9.3, -D / 2 - 0.6));
  for (let i = 0; i < 7; i++) { const a = i * 0.9; hall.add(sphereGeo(0.24, 8, 6), 'metal:#b23b34', T(Math.cos(a) * 1.7, 9.3 + Math.sin(a) * 1.7, -D / 2 - 1.1)); }
  // the clock: a bottle cap with a paper face, on the gable
  hall.add(cylGeo(1.9, 1.9, 0.6, 24), 'metal:#c8a45c', T(0, H + 3.2, -D / 2 - 0.4, Math.PI / 2, 0, 0));
  const clock = new THREE.Mesh(new THREE.CircleGeometry(1.55, 24), new THREE.MeshStandardMaterial({ map: clockTexture(), roughness: 0.85 }));
  clock.position.set(hallX, H + 3.2, z0 - D / 2 - 0.75); clock.rotation.y = Math.PI;
  clock.castShadow = false; clock.receiveShadow = true;
  extra.push(clock);
  // the interior light: the shadow-casting practical, so light falls through the windows
  lights.push({ p: [hallX, 8 + lift, z0 + 1], color: '#ffb35a', intensity: 4.2, dist: 160, prio: 3, shadow: true, flicker: 0.015 });
  if (withHall) b.merge(hall, T(hallX, 0, z0));
  else extra.length = 0;


  // the platform: a stack of card, decked with craft sticks laid across, a painted edge line
  const pz0 = 0.4, pz1 = withHall ? 26 : z0 + D / 2 + 1.5, ph = 2.2;
  const deck = new Builder();
  deck.card(cutPath(rect(-len / 2, pz0, len / 2, pz1), rnd, 0.06, 2), ph - 0.25, 'card:raw', T(0, (ph - 0.25) / 2, 0, Math.PI / 2, 0, 0), { edge: 'edge:' + ((ph - 0.25) / 3).toFixed(3) });
  for (let x = -len / 2 + 0.6; x < len / 2; x += 1.02) {
    for (const zc of [pz0 + 5.6, pz0 + 16.6, pz0 + 22.9]) {
      if (zc > pz1 - 1) continue;
      const lenS = zc > 20 ? 5.8 : 11;
      deck.add(stickGeo(lenS, 0.95, 0.22), 'stain:#b39270', T(x + (rnd() - 0.5) * 0.06, ph - 0.12, zc, 0, Math.PI / 2 + (rnd() - 0.5) * 0.03, 0));
    }
  }
  deck.add(boxGeo(len, 0.06, 0.9), 'paper:#d8b45a', T(0, ph + 0.02, pz0 + 0.8));
  b.merge(deck, T(hallX + pf, 0, 0));

  // the canopy: card roof on craft-stick posts, a scalloped paper valance along its edge
  const cz0 = 3.5, cz1 = z0 - D / 2, cl = 74, cy = 13.5;
  if (withHall) {
  for (const x of [-30, -10, 10, 30]) {
    STICK(b, cy - ph, 0.95, 0.3, 'wood:#efe3c8', upright(hallX + x, ph + (cy - ph) / 2, cz0 + 1, 0, Math.PI / 2));
    STICK(b, cz1 - cz0, 0.95, 0.25, 'wood:#efe3c8', upright(hallX + x, cy - 1.2, (cz0 + cz1) / 2 + 0.5, Math.PI / 2, 0.12));
  }
  const cm = T(hallX, cy + 0.5, cz0 - 0.5, Math.PI / 2 - 0.12, 0, 0);      // rising toward the hall
  b.card(cutPath(rect(-cl / 2, 0, cl / 2, cz1 - cz0 + 1.5), rnd, 0.06, 1.6), 0.9, 'card:#2d3644', cm);
  const val = [[-cl / 2, 0]];
  for (let x = -cl / 2; x < cl / 2 - 0.01; x += 2) { val.push([x + 0.2, -1.1], [x + 1, -1.7], [x + 1.8, -1.1]); }
  val.push([cl / 2, 0], [cl / 2, 1.2], [-cl / 2, 1.2]);
  b.card(new THREE.Shape(val.map(([x, y]) => new THREE.Vector2(x, y))), 0.12, 'paper:' + trim, T(hallX, cy - 0.2, cz0 - 0.6), { edge: 'paper:' + trim });
  for (let row = 0; row < 3; row++) batting(b, cl * 0.96, (cz1 - cz0) * 0.32, 0.8, rnd, T(hallX, cy + 1.1 + row * 0.35, cz0 + 1.6 + row * (cz1 - cz0) * 0.3, -0.12, 0, 0));
  // the name board stands on the canopy, facing the line: a stained plank, painted by hand
  const signW = name.length > 12 ? 34 : 24, sy = cy + 4.4, sz = cz0 + 1.2;
  for (const s of [-1, 1]) STICK(b, 4, 0.95, 0.25, 'wood:#24262c', upright(hallX + s * (signW / 2 - 2), cy + 2, sz + 0.4, 0, Math.PI / 2));
  b.add(boxGeo(signW, 4.2, 0.5), 'stain:#4e3324', T(hallX, sy, sz));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(signW - 0.6, 3.8), new THREE.MeshStandardMaterial({ map: signTexture(name, { w: 1024, h: 128, font: 'bold 62px Georgia, serif', seed: 7 }), transparent: true, roughness: 0.6 }));
  sign.position.set(hallX, sy, sz - 0.48); sign.rotation.y = Math.PI;
  extra.push(sign);
  batting(b, signW, 1.0, 0.8, rnd, T(hallX, sy + 2.2, sz));
  }

  // platform clutter: craft-stick benches, matchbox crates, a suitcase, a thread spool of cable
  for (const x of [-26, 26]) bench(b, hallX + x, ph, 10.5, rnd);
  crate(b, hallX - 39, ph, 9, 0.2, rnd); crate(b, hallX - 37.5, ph, 12.2, -0.3, rnd); crate(b, hallX - 38.4, ph + 2.6, 10.4, 0.5, rnd);
  b.add(boxGeo(4.2, 3, 1.5), 'card:#6e3b2f', T(hallX + 37, ph + 1.5, 9.5, 0, 0.3, 0));
  b.add(boxGeo(1.6, 0.3, 0.3), 'metal:#c8a45c', T(hallX + 37, ph + 3.15, 9.5, 0, 0.3, 0));
  spool(b, hallX + 44, ph, 14, rnd);

  // string lights on twine between the canopy posts: coloured bead bulbs
  const cols = ['#ff5a4a', '#ffd36a', '#5ad06a', '#6aa8ff'];
  for (let i = 0; i < (withHall ? 3 : 0); i++) {
    const xa = -30 + i * 20, xb = xa + 20, pts = [];
    for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push([hallX + xa + 20 * t, cy - 1.4 - Math.sin(t * Math.PI) * 2.6, cz0 + 0.6]); }
    b.add(tubeGeo(pts, 0.06, 24, 4), 'twine');
    for (let k = 1; k < 12; k += 2) b.add(sphereGeo(0.3, 8, 6), 'bulb:' + cols[(k + i) % 4], T(pts[k][0], pts[k][1] - 0.35, pts[k][2]));
  }
  // lamps along the platform edge
  for (const x of [-62, -40, 40, 62]) {
    const lp = lampPost(rnd, 13);
    b.merge(lp.b, T(hallX + x, ph, 4.2));
    for (const l of lp.lights) lights.push({ ...l, p: [l.p[0] + hallX + x, l.p[1] + ph, l.p[2] + 4.2] });
  }
  for (const x of [pf - len / 2 + 5, pf + len / 2 - 5]) for (let row = 0; row < 3; row++) batting(b, 12 - row * 3, 5, 2.2 - row * 0.5, rnd, T(hallX + x, ph + row * 0.7, 9 + row * 5, 0, 0.3, 0));
  return { b, lights, extra, platformH: ph };
}

function bench(b, x, y, z, rnd) {
  for (const dz of [0, 1.05, 2.1]) STICK(b, 9, 0.95, 0.22, 'stain:#7b5236', T(x, y + 2.4, z + dz, 0, (rnd() - 0.5) * 0.02, 0));
  for (const dy of [3.6, 4.7]) STICK(b, 9, 0.95, 0.22, 'stain:#7b5236', T(x, y + dy, z + 2.6, Math.PI / 2, 0, 0, 1, 1, 1, 'YZX'));
  for (const dx of [-3.6, 3.6]) {
    b.add(boxGeo(0.3, 2.4, 2.4), 'wood:#24262c', T(x + dx, y + 1.2, z + 1.05));
    b.add(boxGeo(0.3, 5.2, 0.3), 'wood:#24262c', T(x + dx, y + 2.6, z + 2.75));
  }
}

// a matchbox crate with a printed paper label
function crate(b, x, y, z, ry, rnd) {
  const m = T(x, y + 1.6, z, 0, ry, 0);
  b.add(boxGeo(4.2, 3.2, 2.8), 'print', m);
  tape(b, m.clone().multiply(T(0, 1.62, 0, -Math.PI / 2, 0, 0)), 4.4, 1.2);       // taped down the top seam
  tape(b, m.clone().multiply(T(0, 0.9, -1.42, 0, 0, Math.PI / 2)), 1.8, 1.2);
}

// a wooden thread spool used as a cable drum, wound with red thread
function spool(b, x, y, z) {
  b.add(cylGeo(2.0, 2.0, 0.5, 22), 'wood:raw', T(x, y + 2.0, z - 1.6, Math.PI / 2, 0, 0));
  b.add(cylGeo(2.0, 2.0, 0.5, 22), 'wood:raw', T(x, y + 2.0, z + 1.6, Math.PI / 2, 0, 0));
  b.add(cylGeo(1.45, 1.45, 2.8, 22), 'felt:#9c3b36', T(x, y + 2.0, z, Math.PI / 2, 0, 0));
}

// A buffer stop at the end of the line: a craft-stick frame with a red beam and a red lamp
export function bufferStop(rnd) {
  const b = new Builder();
  for (const s of [-1, 1]) {
    STICK(b, 6, 0.95, 0.25, 'wood:#24262c', T(-1.5, 2.3, s * 2.4, 0, 0, 0.75));
    STICK(b, 4.2, 0.95, 0.25, 'wood:#24262c', upright(0, 2.0, s * 2.4, Math.PI / 2, Math.PI / 2));
  }
  b.add(boxGeo(1.4, 1.4, 7.5), 'wood:#a94743', T(-0.4, 3.0, 0));
  for (const s of [-1, 1]) b.add(cylGeo(0.5, 0.5, 0.6, 12), 'metal:#c8c8cc', T(-1.3, 3.0, s * 2.2, 0, 0, Math.PI / 2));
  b.add(sphereGeo(0.4, 10, 8), 'bulb:#ff4a3a', T(-0.4, 4.2, 0));
  return { b, lights: [{ p: [-0.4, 4.4, 0], color: '#ff5a44', intensity: 0.18, dist: 25, prio: 0.5 }] };
}

// A hand-painted plank sign on a post
export function signpost(rnd, text, { w = 14 } = {}) {
  const b = new Builder(), extra = [];
  b.add(cylGeo(0.3, 0.34, 10, 8), 'wood:raw', T(0, 5, 0));
  b.add(boxGeo(w, 3, 0.45), 'stain:#5b3a28', T(0, 9, 0, 0, 0, (rnd() - 0.5) * 0.05));
  batting(b, w, 1.0, 0.8, rnd, T(0, 10.55, 0));
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.5, 2.6), new THREE.MeshStandardMaterial({ map: signTexture(text, { w: 512, h: 96, font: 'bold 56px Georgia, serif', seed: text.length * 13 }), transparent: true, roughness: 0.6 }));
    m.position.set(0, 9, s * 0.42); if (s < 0) m.rotation.y = Math.PI;
    extra.push(m);
  }
  return { b, lights: [], extra };
}

// The great tree of the North Pole: a tall paper pine hung with bead lights and baubles, a paper
// star on top
export function greatTree(rnd, H = 74) {
  const p = paperPine(rnd, H), b = p.b, lights = [];
  const cols = ['#ff5a4a', '#ffd36a', '#5ad06a', '#7ab0ff', '#ffffff'];
  for (let i = 0; i < 110; i++) {
    const t = i / 110, y = H * (0.18 + 0.74 * t), r = H * 0.36 * (1 - ((y - H * 0.16) / (H * 0.7)) * 0.8) * 0.82 + 0.4, a = i * 2.4;
    const isBulb = i % 3 !== 0;
    b.add(sphereGeo(isBulb ? 0.42 : 0.8, 8, 6), isBulb ? 'bulb:' + cols[i % 5] : 'metal:' + pick(rnd, ['#b23b34', '#d4b060', '#3c6a9a']), T(Math.cos(a) * r, y - r * 0.32, Math.sin(a) * r));
  }
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 1.6 : 4, a = Math.PI / 2 + (i * Math.PI) / 5; star.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  b.card(star, 0.4, 'bulb:#ffd88a', T(0, H + 2.5, 0), { edge: 'metal:#d4b060' });
  lights.push({ p: [0, H + 2.5, -4], color: '#ffd88a', intensity: 1.6, dist: 120, prio: 2 });
  lights.push({ p: [-H * 0.3, H * 0.35, -H * 0.3], color: '#ff6a50', intensity: 0.9, dist: 90, prio: 1.5 });
  lights.push({ p: [H * 0.3, H * 0.5, -H * 0.25], color: '#6ad07a', intensity: 0.8, dist: 90, prio: 1.4 });
  return { b, lights };
}

// A paper star or a cut-paper snowflake hanging on a thread from the studio ceiling
export function hanging(rnd, kind = 'star', size = 6, thread = 400) {
  const b = new Builder();
  b.add(cylGeo(0.035, 0.035, thread, 3), 'thread', T(0, size * 0.45 + thread / 2, 0));
  const g = new THREE.PlaneGeometry(size, size);
  if (kind === 'flake') {
    const k = (rnd() * 4) | 0, uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + (k % 2)) / 2, (uv.getY(i) + (1 - ((k / 2) | 0))) / 2);
  }
  b.add(g, kind === 'flake' ? 'flake' : 'star', T(0, 0, 0));
  return { b, lights: [] };
}
