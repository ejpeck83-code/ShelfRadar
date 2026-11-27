// The diorama is long (50 m of railway), so it is built in 2 m sections around the camera and
// cleared behind it. Each section: felt ground, cardboard terraces, water, the track, and its
// scenery, placed from the journey's seed so a section is always the same when it comes back.
import * as THREE from 'three';
import { R, lateralAt, landAt, railTop, journey } from './route.js';
import { buildGround, buildWater, groundAt, lakeHalf, BED } from './terrain.js';
import { buildTrack } from './track.js';
import * as P from './props.js';
import { instanced, T, Builder } from '../craft/kit.js';
import { mat } from '../craft/materials.js';
import { mulberry32 } from '../rng.js';
import { heroStation, heroReady, authoredHall } from '../scenes/heroStation.js';
import { geometriesOf, hasAsset, HOUSES } from '../assets/loadAssets.js';

export const CH = 200;
export const DEPART = { x: 85, z: 5.6 };             // the departure station (group origin): the hall
                                                      // stands just ahead of the waiting loco
export const ARRIVE = { x: 4960, z: 5.6 };           // the North Pole station
export const TREE = { x: 5088, z: 8 };               // the great tree, at the end of the line

const inBox = (x, z, x0, x1, z0, z1) => x > x0 && x < x1 && z > z0 && z < z1;
function blocked(x, z) {
  return inBox(x, z, DEPART.x - 175, DEPART.x + 75, -8, 75) || inBox(x, z, DEPART.x - 75, DEPART.x + 30, -125, -8) || inBox(x, z, ARRIVE.x - 90, ARRIVE.x + 150, -125, -8) || inBox(x, z, ARRIVE.x - 95, ARRIVE.x + 110, -8, 75) || inBox(x, z, TREE.x - 45, TREE.x + 45, -40, 50);
}

export class World {
  constructor(scene, lighting) {
    this.scene = scene;
    this.lighting = lighting;
    this.chunks = new Map();
    this.hangers = [];
    const rnd = mulberry32(99);
    this.T = {
      pines: [13, 16, 20, 25, 31].map((H) => P.paperPine(rnd, H).b.geometries()),
      slotted: [20, 28, 38].map((H) => P.slottedTree(rnd, H).b.geometries()),
      fence: P.fenceSpan(rnd, 10).b.geometries(),
      drifts: [9, 15, 24].map((L) => P.drift(rnd, L).b.geometries()),
      banks: [11, 17].map((L) => P.feltBank(rnd, L).b.geometries()),
    };
    const lamp = P.lampPost(rnd, 13);
    this.T.lamp = lamp.b.geometries(); this.T.lampLights = lamp.lights;
    // a felt floor out to the horizon under everything (so the world never ends at a section edge)
    const far = new THREE.Mesh(new THREE.CircleGeometry(4200, 48).rotateX(-Math.PI / 2), mat('snowfelt'));
    const uv = far.geometry.getAttribute('uv'), p = far.geometry.getAttribute('position');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
    far.receiveShadow = true;
    this.far = far;
    scene.add(far);
  }

  reset() {
    for (const i of [...this.chunks.keys()]) this.drop(i);
  }

  // the authored models loaded: the scatter pines become the authored paper pine (assets/models/pine_lod.glb)
  useAssets() {
    const H = [13, 16, 20, 25, 31], lod = geometriesOf('pine_lod', 1);
    if (lod) this.T.pines = H.map((h) => geometriesOf('pine_lod', h / 24));
    this.T.tree = geometriesOf('great_tree', 1);     // the authored great tree (one, at the North Pole)
    // the authored houses (assets/models/cottage_*, townhouse_*), instanced per section
    this.T.houses = {};
    for (const [kind, names] of Object.entries(HOUSES)) {
      const list = names.map((n) => [n, geometriesOf(n, 1)]).filter(([, g]) => g);
      if (list.length) this.T.houses[kind] = list;
    }
  }

  drop(i) {
    const c = this.chunks.get(i);
    if (!c) return;
    this.scene.remove(c.g);
    this.lighting.remove(c.lights);
    this.hangers = this.hangers.filter((h) => h.chunk !== i);
    c.g.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      else if (o.isMesh && !o.userData.shared) o.geometry.dispose();
      if (o.isMesh && o.material.map && o.userData.ownTex) o.material.map.dispose();
    });
    this.chunks.delete(i);
  }

  // keep the sections around the camera; build at most `budget` new ones per call
  update(camX, budget = 1) {
    const lo = Math.floor((camX - (this.low ? 500 : 900)) / CH), hi = Math.floor((camX + (this.low ? 800 : 1300)) / CH);
    for (const i of [...this.chunks.keys()]) if (i < lo - 1 || i > hi + 1) this.drop(i);
    const want = [];
    for (let i = lo; i <= hi; i++) if (!this.chunks.has(i)) want.push(i);
    want.sort((a, b) => Math.abs((a + 0.5) * CH - camX) - Math.abs((b + 0.5) * CH - camX));
    for (const i of want.slice(0, budget)) this.chunks.set(i, this.build(i));
    this.far.position.set(camX, -14, 0);
    return want.length;
  }

  build(i) {
    const x0 = i * CH, x1 = x0 + CH, seed = journey.seed * 10007 + i * 31 + 5;
    const g = new THREE.Group(), lights = [];
    g.add(buildGround(x0, x1), buildWater(x0, x1), buildTrack(x0, x1, seed));
    this.scenery(g, lights, x0, x1, seed, i);
    this.scene.add(g);
    this.lighting.add(lights);
    return { g, lights };
  }

  // add a prop's lights (local to its transform m) as practicals
  lightsOf(list, m, out) {
    for (const l of list) out.push({ ...l, world: new THREE.Vector3(...l.p).applyMatrix4(m) });
  }

  // static props are merged into the section's builder: one mesh per material per section
  placeProp(g, lights, prop, m) {
    this.cb.merge(prop.b, m);
    for (const e of prop.extra || []) { e.applyMatrix4(m); e.userData.ownTex = true; g.add(e); }
    this.lightsOf(prop.lights, m, lights);
  }

  scenery(g, lights, x0, x1, seed, ci) {
    const rnd = mulberry32(seed);
    this.cb = new Builder();
    const pines = this.T.pines.map(() => []), slots = this.T.slotted.map(() => []), drifts = this.T.drifts.map(() => []), banks = this.T.banks.map(() => []), fences = [], lamps = [];
    const yawAt = (x) => Math.atan2(-(lateralAt(x + 1) - lateralAt(x - 1)) / 2, 1);

    // ---- the stations, the great tree, the buffer stop ----
    const hero = heroReady();                          // the authored models loaded (assets/models)
    if (DEPART.x - 40 >= x0 && DEPART.x - 40 < x1) {
      const st = P.station(rnd, { name: 'NORTH POLE EXPRESS', len: 232, pf: -62, hall: !hero });
      this.placeProp(g, lights, st, T(DEPART.x, railTop(DEPART.x) - BED, DEPART.z));
      if (hero) heroStation(g, DEPART, railTop(DEPART.x) - BED, groundAt);
    }
    if (DEPART.x - 40 >= x0 && DEPART.x - 40 < x1) {         // the hero picture's foreground
      for (const [fx, fz, L, n, W] of [[DEPART.x - 48, -30, 34, 5, 16], [DEPART.x - 4, -24, 22, 4, 11], [DEPART.x + 26, -34, 40, 6, 18]]) {
        const bank = P.feltBank(rnd, L, n, W), yaw = (rnd() - 0.5) * 0.4;
        if (!hero) this.placeProp(g, lights, bank, T(fx, groundAt(fx, fz) - 0.1, fz, 0, yaw, 0));   // the snow modules stand in
      }
      const ft = P.slottedTree(rnd, 30), dr = P.drift(rnd, 14), fp = P.paperPine(rnd, 34);   // (rnd stays in step)
      if (!hero) {                                    // the authored pines and snow modules stand here instead
        this.placeProp(g, lights, ft, T(DEPART.x - 60, groundAt(DEPART.x - 60, -40), -40, 0, 0.5, 0));
        this.placeProp(g, lights, dr, T(DEPART.x - 22, groundAt(DEPART.x - 22, -22) - 0.4, -22, 0, 0.3, 0));
        this.placeProp(g, lights, fp, T(DEPART.x - 37, groundAt(DEPART.x - 37, -50), -50, 0, 0.6, 0));
      }
      for (let k = 0; k < 4; k++) {
        const fs = P.fenceSpan(rnd, 10), fx = DEPART.x - 18 + k * 10.4, fz = -44 + k * 0.6;
        this.placeProp(g, lights, fs, T(fx, groundAt(fx, fz) - 0.2, fz, 0, 0.03, 0));
      }
      for (const [hx, hy, hz, kind] of [[DEPART.x - 40, 30, -58, 'flake'], [DEPART.x - 2, 34, -62, 'star'], [DEPART.x + 18, 26, -50, 'flake']]) {
        const h = P.hanging(rnd, kind, 4.5, 600), grp = h.b.build({ cast: false });
        grp.position.set(hx, hy, hz); g.add(grp);
        this.hangers.push({ obj: grp, ph: hx, chunk: ci });
      }
    }
    if (ARRIVE.x + 10 >= x0 && ARRIVE.x + 10 < x1) {
      const np = hasAsset('station_np');             // the authored North Pole station (station.py np)
      const st = P.station(rnd, { name: 'NORTH POLE', len: 190, wall: '#3f7a62', hall: !np });
      this.placeProp(g, lights, st, T(ARRIVE.x, railTop(ARRIVE.x) - BED, ARRIVE.z));
      if (np) authoredHall(g, 'station_np', ARRIVE, railTop(ARRIVE.x) - BED);
      const bs = P.bufferStop(rnd);
      this.placeProp(g, lights, bs, T(R.STOP + 22, railTop(R.STOP + 22), lateralAt(R.STOP + 22), 0, Math.PI, 0));
    }
    if (TREE.x >= x0 && TREE.x < x1) {
      const tr = P.greatTree(rnd, 74), m = T(TREE.x, groundAt(TREE.x, TREE.z), TREE.z);
      if (this.T.tree) {                             // the authored tree (great_tree.py); same lights
        g.add(instanced(this.T.tree, [m], { cast: true }));
        this.lightsOf(tr.lights, m, lights);
      } else this.placeProp(g, lights, tr, m);
    }

    // ---- buildings: cottages around the departure town, tall houses in the North Pole city ----
    const houseMs = new Map();                        // authored house variant -> placements
    for (const [xa, xb, kind] of [[-300, 330, 'cottage'], [4700, 5260, 'city']]) {
      for (let x = Math.ceil(xa / 34) * 34; x < xb; x += 34) {
        if (x < x0 || x >= x1) continue;
        for (const side of [-1, 1]) {
          for (const row of kind === 'city' ? [52, 92, 140] : [70, 135]) {
            const xx = x + (rnd() - 0.5) * 10, z = lateralAt(xx) + side * (row + rnd() * 14);
            if (blocked(xx, z) || rnd() < (kind === 'city' ? 0.12 : 0.3)) continue;
            const authored = this.T.houses && this.T.houses[kind];
            if (authored) {                             // modelled front faces +z: turn it to face the line
              const [name] = authored[(rnd() * authored.length) | 0];
              const m = T(xx, groundAt(xx, z) - 0.3, z, 0, (side > 0 ? 0 : Math.PI) + Math.PI + (rnd() - 0.5) * 0.12, 0);
              if (!houseMs.has(name)) houseMs.set(name, []);
              houseMs.get(name).push(m);
              this.lightsOf([{ p: [0, 4.5, 10], color: '#ffb35a', intensity: 0.55, dist: 45, prio: 0.6, flicker: 0.02 }], m, lights);
              continue;
            }
            const prop = kind === 'city' ? P.cityHouse(rnd) : P.cottage(rnd, { w: 13 + rnd() * 6, d: 10 + rnd() * 3, h: 8 + rnd() * 3 });
            this.placeProp(g, lights, prop, T(xx, groundAt(xx, z) - 0.2, z, 0, side > 0 ? 0 : Math.PI, 0));
          }
        }
      }
    }

    for (const [name, ms] of houseMs) {
      const geoms = Object.values(this.T.houses).flat().find(([n]) => n === name)[1];
      g.add(instanced(geoms, ms));
    }

    // ---- trees, drifts, fences, lamps, by landscape ----
    const step = 6;
    for (let x = x0; x < x1; x += step) {
      const land = landAt(x), zt = lateralAt(x);
      const dens = { town: 0.5, forest: 2.2, mountain: 0.9, lake: 0.35, tundra: 0.35, city: 0.4 }[land];
      let n = Math.floor(dens) + (rnd() < dens % 1 ? 1 : 0);
      while (n--) {
        const xx = x + rnd() * step, side = rnd() < 0.5 ? -1 : 1;
        const near = rnd() < 0.42;
        const d = near ? 15 + rnd() * 60 : 75 + Math.pow(rnd(), 0.7) * 260;
        const z = zt + side * d;
        if (blocked(xx, z)) continue;
        if (land === 'lake' && Math.abs(z - zt) < lakeHalf(xx) + 40) continue;
        if ((land === 'town' || land === 'city') && d < 40) continue;
        const y = groundAt(xx, z);
        const s = 0.85 + rnd() * 0.35;
        if (near && land !== 'tundra') pines[(rnd() * pines.length) | 0].push(T(xx, y - 0.3, z, 0, rnd() * 6.28, (rnd() - 0.5) * 0.04, s));
        else slots[(rnd() * slots.length) | 0].push(T(xx, y - 0.2, z, 0, rnd() * 6.28, 0, s));
      }
      // cotton banks along the line, and drifts out on the snow
      if (rnd() < 0.3 && land !== 'lake') {
        const side = rnd() < 0.5 ? -1 : 1, d = 9 + rnd() * 6, xx = x + rnd() * step, z = zt + side * d;
        if (!blocked(xx, z) && !(land === 'mountain' && side > 0)) banks[(rnd() * 2) | 0].push(T(xx, groundAt(xx, z) - 0.15, z, 0, yawAt(xx) + (rnd() - 0.5) * 0.3, 0));
      }
      if (rnd() < (land === 'tundra' ? 0.6 : 0.22)) {
        const side = rnd() < 0.5 ? -1 : 1, d = 30 + rnd() * 300, xx = x + rnd() * step, z = zt + side * d;
        if (!blocked(xx, z) && !(land === 'lake' && d < lakeHalf(xx) + 20)) drifts[1 + ((rnd() * 2) | 0)].push(T(xx, groundAt(xx, z) - 0.8, z, 0, rnd() * 6.28, 0, 0.8 + rnd() * 0.8));
      }
    }
    // fences: short runs following the line in the forest and the tundra
    for (let k = 0; k < 2; k++) {
      const xs = x0 + rnd() * (CH - 60), land = landAt(xs);
      if (!(land === 'forest' || land === 'tundra' || land === 'town') || rnd() < 0.35) continue;
      const side = rnd() < 0.5 ? -1 : 1, off = 24 + rnd() * 10, spans = 3 + ((rnd() * 4) | 0);
      for (let s = 0; s < spans; s++) {
        const xx = xs + s * 10, z = lateralAt(xx) + side * off;
        if (blocked(xx, z)) continue;
        fences.push(T(xx, groundAt(xx, z) - 0.2, z, 0, yawAt(xx), 0));
      }
    }
    // lamps along the line in the towns, a pair at each trestle
    for (let x = Math.ceil(x0 / 56) * 56; x < x1; x += 56) {
      const land = landAt(x);
      if (land !== 'town' && land !== 'city') continue;
      const side = (x / 56) % 2 ? 1 : -1, z = lateralAt(x) + side * 13.5;
      if (blocked(x, z)) continue;
      lamps.push(T(x, groundAt(x, z), z));
    }
    for (const c of [880, 1250]) if (c >= x0 && c < x1) for (const s of [-1, 1]) { const x = c + s * 50, z = lateralAt(x) - 9; lamps.push(T(x, groundAt(x, z), z)); }
    // signs
    const signs = [[R.CLIMB + 30, 11, 'GRADE 1 IN 4'], [R.CREST + 12, -11, 'SUMMIT'], [2990, -14, 'THIN ICE'], [4300, 16, 'NORTH POLE  1 MILE']];
    for (const [sx, dz, text] of signs) {
      if (sx < x0 || sx >= x1) continue;
      const z = lateralAt(sx) + dz;
      this.placeProp(g, lights, P.signpost(rnd, text, { w: text.length > 10 ? 22 : 15 }), T(sx, groundAt(sx, z) - 0.3, z, 0, dz > 0 ? 0 : Math.PI, 0));
    }
    // things hanging on threads near the line (they pass close to the camera, out of focus)
    for (let k = 0; k < 2; k++) {
      const xx = x0 + rnd() * CH, side = rnd() < 0.5 ? -1 : 1, z = lateralAt(xx) + side * (24 + rnd() * 30);
      if (!['town', 'forest', 'city'].includes(landAt(xx)) || (blocked(xx, z) && landAt(xx) !== 'town')) continue;
      const h = P.hanging(rnd, rnd() < 0.6 ? 'flake' : 'star', 3 + rnd() * 2.5, 600);
      const grp = h.b.build({ cast: false });
      grp.position.set(xx, groundAt(xx, z) + 14 + rnd() * 18, z);
      g.add(grp);
      this.hangers.push({ obj: grp, ph: rnd() * 9, chunk: ci });
    }

    if (this.cb.parts.size) g.add(this.cb.build());
    this.cb = null;
    pines.forEach((ms, k) => g.add(instanced(this.T.pines[k], ms)));
    slots.forEach((ms, k) => g.add(instanced(this.T.slotted[k], ms)));
    drifts.forEach((ms, k) => g.add(instanced(this.T.drifts[k], ms)));
    banks.forEach((ms, k) => g.add(instanced(this.T.banks[k], ms)));
    g.add(instanced(this.T.fence, fences));
    g.add(instanced(this.T.lamp, lamps));
    for (const m of lamps) this.lightsOf(this.T.lampLights, m, lights);
    g.traverse((o) => { if (o.isInstancedMesh) o.userData.shared = true; });
  }

  animate(t) {
    for (const h of this.hangers) {
      h.obj.rotation.y = Math.sin(t * 0.35 + h.ph) * 1.2;
      h.obj.rotation.z = Math.sin(t * 0.9 + h.ph) * 0.015;
    }
  }
}
