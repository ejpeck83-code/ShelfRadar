// The train: a model maker's Christmas locomotive in painted wood and cardstock with brass
// accents, a tender, and three coaches with warm vellum windows. Forward is +x, the rail top is
// y = 0, the track centre z = 0 (in each car's own frame).
import * as THREE from 'three';
import { Builder, T, cutPath, rect, cylGeo, sphereGeo, boxGeo, lumpyGeo, stickGeo, tubeGeo, latheGeo, batting, shadowDecal } from '../craft/kit.js';
import { mat, PAL } from '../craft/materials.js';
import { signTexture } from '../craft/textures.js';
import { GAUGE } from '../world/track.js';
import { mulberry32 } from '../rng.js';

const AX = (m) => m.multiply(T(0, 0, 0, Math.PI / 2, 0, 0));      // turn a cylinder's axis from y to z

// ---------- wheels ----------
function driverWheel(r, color) {
  const b = new Builder();
  b.add(cylGeo(r, r, 0.5, 30), 'wood:' + color, AX(T()));
  b.add(cylGeo(r + 0.12, r + 0.12, 0.42, 30, true), 'metal:#9aa0a8', AX(T()));
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    b.add(boxGeo(r * 0.82, 0.22, 0.1), 'wood:#efe3c8', T(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, 0.28, 0, 0, a));
  }
  b.add(boxGeo(r * 0.7, r * 0.35, 0.14), 'wood:#24262c', T(-r * 0.55, 0, 0.3));          // counterweight
  b.add(cylGeo(0.5, 0.5, 0.3, 16), 'metal:#c9a45c', AX(T(0, 0, 0.35)));
  b.add(cylGeo(0.2, 0.2, 0.7, 10), 'metal:#c8ccd2', AX(T(r * 0.48, 0, 0.55)));            // crank pin
  return b;
}
// a sewing button: the coaches' and tender's wheels
function buttonWheel(r) {
  const b = new Builder();
  b.add(latheGeo([[0, -0.22], [r * 0.85, -0.22], [r, -0.12], [r, 0.12], [r * 0.85, 0.22], [r * 0.7, 0.14], [0, 0.14]], 24), 'plastic:#3d4250', AX(T()));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    b.add(cylGeo(0.14, 0.14, 0.1, 8), 'plastic:#14161a', AX(T(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3, 0.13)));
  }
  return b;
}

// ---------- the locomotive ----------
function buildLoco(rnd) {
  const b = new Builder();
  const RED = PAL.red, BLK = '#24262c', BRASS = 'metal:#c9a45c', GREEN = PAL.pine;
  // frame and running boards
  b.add(boxGeo(21, 1.4, 4.6), 'wood:' + BLK, T(-0.5, 2.6, 0));
  for (const s of [-1, 1]) {
    b.add(boxGeo(17.5, 0.28, 1.5), 'wood:' + BLK, T(0.6, 3.6, s * 3.3));
    b.add(boxGeo(17.5, 0.3, 0.12), 'paper:' + RED, T(0.6, 3.5, s * 4.06));
  }
  // boiler: painted wood with brass bands; smokebox in black with a big button for its door
  b.add(cylGeo(2.9, 2.9, 13, 28), 'wood:' + RED, T(1.3, 6.1, 0, 0, 0, Math.PI / 2));
  for (const x of [-3.6, 1.0, 5.4]) b.add(cylGeo(2.96, 2.96, 0.38, 28), BRASS, T(x, 6.1, 0, 0, 0, Math.PI / 2));
  b.add(cylGeo(3.05, 3.05, 2.8, 28), 'wood:' + BLK, T(9.2, 6.1, 0, 0, 0, Math.PI / 2));
  b.add(latheGeo([[0, 0], [2.5, 0], [2.65, 0.25], [2.6, 0.5], [2.1, 0.62], [0, 0.62]], 28), 'plastic:#2b2e35', T(10.55, 6.1, 0, 0, 0, -Math.PI / 2));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    b.add(cylGeo(0.3, 0.3, 0.2, 10), 'plastic:#121317', T(11.1, 6.1 + Math.sin(a) * 0.75, Math.cos(a) * 0.75, 0, 0, Math.PI / 2));
  }
  // chimney (a flared paper tube with a brass cap), domes (beads), bell, whistle
  b.add(latheGeo([[1.0, 0], [0.95, 2.2], [1.15, 3.1], [1.45, 3.7], [1.45, 4.0], [1.0, 4.0]], 22), 'card:' + BLK, T(9.0, 8.4, 0));
  b.add(cylGeo(1.5, 1.5, 0.3, 22), BRASS, T(9.0, 12.45, 0));
  b.add(sphereGeo(1.45, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), BRASS, T(3.2, 8.5, 0));
  b.add(cylGeo(1.45, 1.6, 0.6, 20), BRASS, T(3.2, 8.4, 0));
  b.add(sphereGeo(1.05, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), 'wood:' + RED, T(-0.8, 8.6, 0));
  b.add(latheGeo([[0.85, 0], [0.8, 0.1], [0.55, 0.7], [0.35, 1.3], [0.05, 1.4]], 16), BRASS, T(6.4, 8.8, 0));
  b.add(boxGeo(0.3, 0.8, 0.3), 'wood:' + BLK, T(6.4, 8.6, 0));
  b.add(cylGeo(0.22, 0.28, 1.4, 10), BRASS, T(-3.9, 9.4, 0));
  // headlamp: a little black box with a glass bead lens
  b.add(boxGeo(1.9, 1.9, 1.9), 'wood:' + BLK, T(10.3, 9.7, 0));
  b.add(cylGeo(0.95, 0.95, 0.25, 18), BRASS, T(11.28, 9.7, 0, 0, 0, Math.PI / 2));
  b.add(sphereGeo(0.75, 16, 10), 'bulb:#ffe2a8', T(11.35, 9.7, 0));
  b.add(boxGeo(2.3, 0.3, 2.3), 'wood:' + BLK, T(10.3, 10.8, 0));
  // handrails on brass stanchions
  for (const s of [-1, 1]) {
    b.add(tubeGeo([[-4.8, 7.7, s * 3.15], [2, 7.75, s * 3.15], [9.6, 7.6, s * 3.25]], 0.09, 20, 5), BRASS);
    for (const x of [-3.5, 0.6, 4.6, 8.4]) b.add(cylGeo(0.07, 0.07, 0.8, 5), BRASS, T(x, 7.3, s * 3.0));
  }
  // cylinders: paper tubes painted black, brass bands
  for (const s of [-1, 1]) {
    b.add(cylGeo(1.15, 1.15, 3.6, 18), 'card:' + BLK, T(6.6, 2.7, s * 3.45, 0, 0, Math.PI / 2));
    for (const x of [5.0, 8.2]) b.add(cylGeo(1.2, 1.2, 0.25, 18), BRASS, T(x, 2.7, s * 3.45, 0, 0, Math.PI / 2));
    b.add(boxGeo(5.4, 0.2, 0.3), 'metal:#c8ccd2', T(2.6, 2.75, s * 3.55));               // slide bar
  }
  // buffer beam and a cowcatcher fanned from red craft sticks, snow on top
  b.add(boxGeo(1.2, 1.6, 8.2), 'wood:' + RED, T(11.3, 2.4, 0));
  for (let i = 0; i < 7; i++) {
    const z = -3.3 + i * 1.1, len = 4.2 - Math.abs(z) * 0.35;
    b.add(stickGeo(len, 0.8, 0.2), 'wood:#6e2522', T(12.6, 1.0, z, Math.PI / 2, -z * 0.22, -0.55, 1, 1, 1, 'YZX'));
  }
  batting(b, 6, 1.2, 0.7, rnd, T(12.0, 1.85, 0, 0, Math.PI / 2, 0));
  // the cab: cardstock painted pine green, cream trim, windows cut out, a curved roof with snow
  const cab = new Builder(), cx0 = -11.6, cx1 = -4.9, cw = 3.7;
  for (const s of [-1, 1]) {
    const sh = cutPath(rect(cx0, 3.4, cx1, 12), rnd, 0.03, 1.2);
    const win = new THREE.Path(), wr = (cx1 - 1.0 - (cx0 + 1.4)) / 2;
    win.moveTo(cx0 + 1.4, 7.2); win.lineTo(cx1 - 1.0, 7.2); win.lineTo(cx1 - 1.0, 9.2); win.absarc(cx0 + 1.4 + wr, 9.2, wr, 0, Math.PI, false); win.lineTo(cx0 + 1.4, 7.2);
    sh.holes = [win];
    cab.card(sh, 0.3, 'card:' + GREEN, T(0, 0, s * cw));
    cab.add(boxGeo(cx1 - cx0 + 0.4, 0.45, 0.14), 'wood:#efe3c8', T((cx0 + cx1) / 2, 7.4, s * (cw + 0.2)));
  }
  const RC = 8.8, RR = 4.9;                                        // the roof arc: centre height, radius
  const arc = (w, n) => { const p = []; for (let i = 0; i <= n; i++) { const z = w - (2 * w * i) / n; p.push([z, RC + Math.sqrt(RR * RR - z * z)]); } return p; };
  const front = cutPath([[-cw, 3.4], [cw, 3.4], ...arc(cw, 10)], rnd, 0.03, 1.2);
  front.holes = [-1, 1].map((s) => { const p = new THREE.Path(); p.absarc(s * 2.0, 10.1, 0.85, 0, Math.PI * 2, false); return p; });
  cab.card(front, 0.3, 'card:' + GREEN, T(cx1, 0, 0, 0, Math.PI / 2, 0));
  for (const s of [-1, 1]) cab.add(new THREE.TorusGeometry(0.92, 0.12, 6, 18), BRASS, T(cx1 + 0.2, 10.1, s * 2.0, 0, Math.PI / 2, 0));
  const roof = new THREE.CylinderGeometry(RR, RR, cx1 - cx0 + 2.2, 20, 1, true, Math.PI / 2 - 1.1, 2.2);
  roof.rotateZ(Math.PI / 2);
  cab.add(roof, 'card:#2b2f36', T((cx0 + cx1) / 2, RC, 0));
  batting(cab, cx1 - cx0, 2.6, 0.7, rnd, T((cx0 + cx1) / 2 - 0.3, RC + RR - 0.1, 0));
  cab.add(boxGeo(1.6, 1.6, 2.2), 'bulb:#ff7a2a', T(cx0 + 1.6, 4.6, 0));                // firebox glow
  b.merge(cab);
  return b;
}

function buildTender(rnd) {
  const b = new Builder();
  b.add(boxGeo(13.5, 1.2, 6.4), 'wood:#24262c', T(0, 2.3, 0));
  for (const s of [-1, 1]) {
    b.card(cutPath(rect(-6.6, 2.9, 6.6, 8.6), rnd, 0.03, 1.2), 0.3, 'card:#24262c', T(0, 0, s * 3.55));
    b.add(boxGeo(12.6, 0.5, 0.12), 'paper:' + PAL.red, T(0, 5.6, s * 3.72));
    b.add(boxGeo(12.8, 0.22, 0.1), 'paper:#d4b060', T(0, 6.15, s * 3.73));
  }
  for (const s of [-1, 1]) b.card(cutPath(rect(-3.55, 2.9, 3.55, 8.6), rnd, 0.03, 1.2), 0.3, 'card:#24262c', T(s * 6.6, 0, 0, 0, Math.PI / 2, 0));
  b.add(boxGeo(13, 0.4, 6.8), 'wood:#efe3c8', T(0, 8.7, 0));
  for (let i = 0; i < 16; i++) b.add(lumpyGeo(0.9 + rnd() * 0.6, 1, i, 0.4, 0.8, 1.6, -0.3), 'felt:#1a1b20', T(-4.5 + rnd() * 9, 8.8 + rnd() * 0.8, -2.2 + rnd() * 4.4));
  for (let i = 0; i < 6; i++) b.add(lumpyGeo(0.6, 1, 30 + i, 0.4, 0.5, 1.6, -0.3), 'cotton', T(-4 + rnd() * 8, 9.7, -2 + rnd() * 4));
  return b;
}

// a coach: painted wood sides with a row of window holes, lit vellum inside, paper passengers
function buildCoach(rnd, { last = false } = {}) {
  const b = new Builder(), L = 13.2, cw = 3.85, extra = [];
  b.add(boxGeo(2 * L + 0.4, 0.9, 7.4), 'wood:#24262c', T(0, 2.4, 0));
  const xs = [];
  for (let i = 0; i < 7; i++) xs.push(-L + 2.6 + i * ((2 * L - 5.2) / 6));
  for (const s of [-1, 1]) {
    const sh = cutPath(rect(-L, 2.85, L, 10.6), rnd, 0.03, 1.4);
    sh.holes = xs.map((x) => cutPath(rect(x - 1.15, 5.4, x + 1.15, 8.6), rnd, 0.03, 0.8, THREE.Path));
    b.card(sh, 0.32, 'wood:' + PAL.pine, T(0, 0, s * cw), { edge: 'wood:' + PAL.pine });
    b.add(boxGeo(2 * L, 0.45, 0.12), 'paper:#e6d8bc', T(0, 9.3, s * (cw + 0.19)));
    b.add(boxGeo(2 * L, 0.18, 0.1), 'paper:#d4b060', T(0, 4.6, s * (cw + 0.19)));
    b.add(boxGeo(2 * L - 0.6, 3.9, 0.05), 'vellum:#ffbf66', T(0, 7.0, s * (cw - 0.42)));
    for (const x of xs) {                                         // passengers: paper silhouettes
      if (rnd() < 0.35) continue;
      const hx = x + (rnd() - 0.5) * 0.8, hy = 6.4 + rnd() * 0.5;
      b.add(sphereGeo(0.62, 10, 8), 'paper:#2a2224', T(hx, hy + 1.1, s * (cw - 0.36), 0, 0, 0, 1, 1.08, 0.12));
      b.add(sphereGeo(1.0, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), 'paper:#2a2224', T(hx, hy - 0.2, s * (cw - 0.36), 0, 0, 0, 1, 0.9, 0.12));
    }
  }
  const RC = 6.4, RR = 5.6;
  for (const s of [-1, 1]) {
    const arcPts = [];
    for (let i = 0; i <= 10; i++) { const z = cw - (2 * cw * i) / 10; arcPts.push([z, RC + Math.sqrt(RR * RR - z * z) - 0.1]); }
    const sh = cutPath([[-cw, 2.85], [cw, 2.85], ...arcPts], rnd, 0.03, 1.2);
    sh.holes = [cutPath(rect(-1.1, 2.9, 1.1, 8.0), rnd, 0.03, 0.8, THREE.Path)];
    b.card(sh, 0.32, 'wood:' + PAL.pine, T(s * L, 0, 0, 0, Math.PI / 2, 0), { edge: 'wood:' + PAL.pine });
    b.add(boxGeo(0.05, 5.0, 2.1), 'vellum:#ffb35a', T(s * (L - 0.4), 5.4, 0));
  }
  const roof = new THREE.CylinderGeometry(RR, RR, 2 * L + 1.2, 24, 1, true, Math.PI / 2 - 0.85, 1.7);
  roof.rotateZ(Math.PI / 2);
  b.add(roof, 'card:#2b2f36', T(0, 6.4, 0));
  batting(b, L * 1.3, 2.4, 0.6, rnd, T(rnd() * 3 - 1.5, 11.75, 0));
  for (const s of [-1, 1]) b.add(boxGeo(1.4, 6.5, 6.0), 'card:#1e2027', T(s * (L + 0.7), 6.0, 0));   // gangway bellows
  if (last) {                                                    // the observation platform
    b.add(boxGeo(3.2, 0.5, 7.4), 'wood:#24262c', T(-L - 1.8, 2.6, 0));
    b.add(tubeGeo([[-L - 3.3, 6.2, -3.4], [-L - 3.3, 6.2, 3.4]], 0.12, 8, 5), 'metal:#c9a45c');
    for (const z of [-3.4, -1.7, 0, 1.7, 3.4]) b.add(cylGeo(0.08, 0.08, 3.2, 5), 'metal:#c9a45c', T(-L - 3.3, 4.6, z));
    for (const s of [-1, 1]) b.add(tubeGeo([[-L - 3.3, 6.2, s * 3.4], [-L - 0.4, 6.2, s * 3.6]], 0.12, 6, 5), 'metal:#c9a45c');
    b.add(sphereGeo(0.5, 12, 8), 'bulb:#ff3a2a', T(-L - 3.4, 7.2, 2.6));
  }
  return { b, extra };
}

function bogie(b, x, r) {
  b.add(boxGeo(7.2, 0.9, 5.2), 'wood:#24262c', T(x, r + 0.3, 0));
  for (const s of [-1, 1]) b.add(boxGeo(7.6, 0.7, 0.3), 'metal:#5a5e66', T(x, r, s * (GAUGE + 0.75)));
}

// ---------- the train ----------
export const CARS = [
  { kind: 'loco', half: 12.4, gap: 0 },
  { kind: 'tender', half: 7, gap: 1.4 },
  { kind: 'coach', half: 14.4, gap: 1.6 },
  { kind: 'coach', half: 14.4, gap: 1.6 },
  { kind: 'coach', half: 14.4, gap: 1.6, last: true },
];

export class Train {
  constructor(scene) {
    const rnd = mulberry32(2412);
    this.group = new THREE.Group();
    scene.add(this.group);
    this.cars = [];
    this.wheels = [];         // { obj, r }
    this.rods = [];
    this.glbRods = [];        // the authored model's rods (adoptLoco)
    this.lights = [];         // practicals that move with the train (for the light pool)
    let off = 0;
    for (let i = 0; i < CARS.length; i++) {
      const def = CARS[i];
      if (i > 0) off += CARS[i - 1].half + def.gap + def.half;
      const car = new THREE.Group();
      car.rotation.order = 'YZX';
      this.group.add(car);
      let b, extra = [];
      if (def.kind === 'loco') b = buildLoco(rnd);
      else if (def.kind === 'tender') { b = buildTender(rnd); bogie(b, -3.6, 1.2); bogie(b, 3.6, 1.2); }
      else { const c = buildCoach(rnd, { last: def.last }); b = c.b; extra = c.extra; bogie(b, -9, 1.2); bogie(b, 9, 1.2); }
      const body = b.build({ wobble: 0.05 });
      body.userData.procedural = true;
      car.add(body);
      const sd = shadowDecal(def.half * 2 + 3, 10, 0.55);       // the soft dark under the chassis
      sd.position.y = -0.62;
      car.add(sd);
      for (const e of extra) car.add(e);
      this.cars.push({ obj: car, off, def });
      // wheels
      if (def.kind === 'loco') {
        const drivers = driverWheel(2.1, PAL.red).geometries({ wobble: 0 }), pilot = driverWheel(1.15, PAL.red).geometries({ wobble: 0 }), trail = driverWheel(1.35, PAL.red).geometries({ wobble: 0 });
        for (const s of [-1, 1]) {
          for (const x of [-6.2, -1.6, 3.0]) this.addWheel(car, drivers, x, 2.1, s, 2.1);
          this.addWheel(car, pilot, 9.5, 1.15, s, 1.15);
          this.addWheel(car, trail, -9.8, 1.35, s, 1.35);
          this.rods.push(this.makeRods(car, s));
        }
      } else {
        const bw = buttonWheel(1.2).geometries({ wobble: 0 });
        const xs = def.kind === 'tender' ? [-5.4, -1.8, 1.8, 5.4] : [-10.6, -7.4, 7.4, 10.6];
        for (const s of [-1, 1]) for (const x of xs) this.addWheel(car, bw, x, 1.2, s, 1.2);
      }
      // the warm light inside each coach spills onto the snow beside the line
      if (def.kind === 'coach') this.lights.push({ obj: car, local: new THREE.Vector3(0, 6.5, 0), color: '#ffb760', intensity: 0.55, dist: 55, prio: 1.6, flicker: 0.02 });
      if (def.last) this.lights.push({ obj: car, local: new THREE.Vector3(-17, 7.2, 2.6), color: '#ff3a2a', intensity: 0.12, dist: 30, prio: 0.7 });
    }
    this.loco = this.cars[0].obj;
    // headlamp: a warm spotlight that throws the train's light down the line (and casts shadows)
    const head = new THREE.SpotLight('#ffd49a', 3200, 420, 0.42, 0.65, 2);
    head.position.set(11.6, 9.7, 0);
    head.target.position.set(60, 2, 0);
    head.castShadow = true;
    head.shadow.mapSize.set(1024, 1024);
    head.shadow.camera.near = 1; head.shadow.camera.far = 420;
    head.shadow.bias = -0.0006; head.shadow.normalBias = 0.04; head.shadow.radius = 4; head.shadow.blurSamples = 8;
    this.loco.add(head, head.target);
    this.headlamp = head;
    // the firebox glow in the cab (small, no shadow)
    const fire = new THREE.PointLight('#ff8a3a', 22, 7, 2);
    fire.position.set(-10, 6, 0);
    this.loco.add(fire);
    this.fire = fire;
    // contact shadows under each car (soft, on the ground: added in update)
    this.chimneyLocal = new THREE.Vector3(9.0, 12.7, 0);
    this.cylLocal = new THREE.Vector3(8.6, 2.2, 3.6);
    this.wheelAngle = 0;
  }

  addWheel(car, geoms, x, r, side, radius) {
    const w = new THREE.Group();
    for (const [k, g] of geoms) {
      const m = new THREE.Mesh(g, mat(k));
      m.castShadow = true; m.receiveShadow = true;
      w.add(m);
    }
    w.position.set(x, r, side * (GAUGE + 0.3));
    if (side < 0) w.rotation.y = Math.PI;            // the painted face (and crank) outward
    car.add(w);
    this.wheels.push({ obj: w, r: radius, side });
  }

  makeRods(car, s) {
    const rod = new THREE.Mesh(boxGeo(9.6, 0.42, 0.18), mat('metal:#c8ccd2'));
    const main = new THREE.Mesh(boxGeo(6.4, 0.38, 0.16), mat('metal:#c8ccd2'));
    const cross = new THREE.Mesh(boxGeo(0.9, 0.7, 0.3), mat('metal:#9aa0a8'));
    for (const m of [rod, main, cross]) { m.castShadow = true; car.add(m); }
    return { rod, main, cross, s };
  }

  // Place every car along the path. path(d) -> {x, y, z} at arc distance d behind the head
  // (d = 0 is the loco centre). dist: total distance travelled (turns the wheels).
  update(path, dist, t, speed) {
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
    for (const c of this.cars) {
      const a = path(c.off - c.def.half * 0.62), b = path(c.off + c.def.half * 0.62);
      p0.set(a.x, a.y, a.z); p1.set(b.x, b.y, b.z);
      const dx = p0.x - p1.x, dy = p0.y - p1.y, dz = p0.z - p1.z, L = Math.hypot(dx, dz) || 1;
      c.obj.position.set((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2);
      const k = c.off * 0.07;
      const rock = Math.sin(t * 6.1 + k) * 0.006 * Math.min(1, speed / 20) + (a.roll || 0);
      c.obj.rotation.set(rock, Math.atan2(-dz, dx) + (a.yawOff || 0), Math.atan2(dy, L) + Math.sin(t * 4.3 + k) * 0.002 * Math.min(1, speed / 20));
    }
    // wheels turn with the distance travelled; the rods follow the drivers' cranks
    // (the left side's wheels are turned over, and quartered 90 degrees as on a real engine)
    for (const w of this.wheels) w.obj.rotation.z = w.glb ? (-dist / w.r) * w.dir + w.phase : w.side < 0 ? dist / w.r + Math.PI / 2 : -dist / w.r;
    const th = -dist / 2.1;
    for (const r of this.glbRods) {
      // the authored rods were modelled at crank angle 0 (pins forward): move them from there
      const ph = th + r.phase, cr = 2.1 * 0.48;
      const pin = new THREE.Vector2(-1.6 + Math.cos(ph) * cr, 2.1 + Math.sin(ph) * cr), slideY = 2.75, Lr = 6.4;
      r.rod.position.x = pin.x; r.rod.position.y = pin.y;
      const xh = pin.x + Math.sqrt(Math.max(0.1, Lr * Lr - (pin.y - slideY) ** 2));
      r.cross.position.x = xh;
      r.main.position.x = (xh + pin.x) / 2; r.main.position.y = (slideY + pin.y) / 2;
      r.main.rotation.set(0, 0, Math.atan2(slideY - pin.y, xh - pin.x));
    }
    for (const r of this.rods) {
      const ph = th + (r.s > 0 ? 0 : Math.PI / 2), cr = 2.1 * 0.48;
      const px = Math.cos(ph) * cr, py = 2.1 + Math.sin(ph) * cr, z = r.s * (GAUGE + 0.95);
      r.rod.position.set(-1.6 + px, py, z);
      const pin = new THREE.Vector2(-1.6 + px, py), slideY = 2.75, Lr = 6.4;
      const xh = pin.x + Math.sqrt(Math.max(0.1, Lr * Lr - (pin.y - slideY) ** 2));
      r.cross.position.set(xh, slideY, r.s * (GAUGE + 1.3));
      r.main.position.set((xh + pin.x) / 2, (slideY + pin.y) / 2, r.s * (GAUGE + 1.15));
      r.main.rotation.z = Math.atan2(slideY - pin.y, xh - pin.x);
    }
  }

  // Swap the procedural engine for the authored model (assets/models/locomotive.glb). The model's
  // running gear is named (see docs/ASSET_SPEC.md); it turns on the same timing as before.
  adoptLoco(model) {
    if (!model) return false;
    const car = this.loco;
    for (const o of [...car.children]) if (o.userData.procedural) car.remove(o);
    this.wheels = this.wheels.filter((w) => { if (w.obj.parent === car) { car.remove(w.obj); return false; } return true; });
    for (const r of this.rods) for (const m of [r.rod, r.main, r.cross]) car.remove(m);
    this.rods = [];
    car.add(model);
    const get = (n) => model.getObjectByName(n);
    // the R side (+z) leads; the L side's cranks are quartered 90 degrees behind, as on a real engine
    const phase = (n) => (n.includes('_L') ? Math.PI / 2 : 0);
    for (const s of ['L', 'R']) {
      const named = [[1, 2, 3].map((i) => 'driver_' + s + i), 2.1], small = [['pilot_' + s], 1.15], trail = [['trailing_' + s], 1.35];
      for (const [names, r] of [named, small, trail]) for (const n of names) {
        const o = get(n);                          // the node itself (its meshes are children named n_1, n_2 ...)
        if (o) this.wheels.push({ obj: o, r, glb: true, dir: 1, phase: r === 2.1 ? phase(n) : 0 });
      }
    }
    for (const s of ['L', 'R']) {
      const rod = get('coupling_rod_' + s), main = get('main_rod_' + s), cross = get('crosshead_' + s);
      if (rod && main && cross) this.glbRods.push({ rod, main, cross, phase: phase('_' + s) });
    }
    const at = (n, v) => { const o = get(n); if (o) v.copy(o.position); return v; };
    at('headlamp', this.headlamp.position);
    this.headlamp.target.position.set(this.headlamp.position.x + 50, 2, 0);
    at('chimney', this.chimneyLocal);
    at('firebox_light', this.fire.position);
    this.glbLoco = model;
    return true;
  }

  // Swap each procedural car of a kind ('coach', 'tender') for a copy of the authored one
  // (assets/models/<kind>.glb). Its button wheels (wheel_1..8) spin about their own face axis, which
  // points outward on both sides; a coach's observation platform stays only on the last coach.
  adoptCars(kind, make) {
    let n = 0;
    for (const c of this.cars) {
      if (c.def.kind !== kind) continue;
      const model = make();
      if (!model) return n;
      const car = c.obj;
      for (const o of [...car.children]) if (o.userData.procedural) car.remove(o);
      this.wheels = this.wheels.filter((w) => { if (w.obj.parent === car) { car.remove(w.obj); return false; } return true; });
      car.add(model);
      const obs = model.getObjectByName('observation'), rear = model.getObjectByName('gangway_rear');
      if (obs && !c.def.last) obs.parent.remove(obs);
      if (rear && c.def.last) rear.parent.remove(rear);         // nothing couples behind the last coach
      const axis = new THREE.Vector3();
      for (let i = 1; i <= 8; i++) {
        const o = model.getObjectByName('wheel_' + i);
        if (!o) continue;
        axis.set(0, 0, 1).applyQuaternion(o.quaternion);     // the button's face axis, in the car
        this.wheels.push({ obj: o, r: 1.2, glb: true, dir: Math.sign(axis.z) || 1, phase: i * 0.7 });
      }
      if (c.def.last) {                                      // the tail lamp's light sits on the red bead
        const lamp = model.getObjectByName('tail_lamp'), l = this.lights.find((q) => q.obj === car && q.color === '#ff3a2a');
        if (lamp && l) { model.updateMatrixWorld(true); l.local = car.worldToLocal(lamp.getWorldPosition(new THREE.Vector3())); }
      }
      n++;
    }
    return n;
  }

  worldOf(local, out = new THREE.Vector3()) { return out.copy(local).applyMatrix4(this.loco.matrixWorld); }
}
