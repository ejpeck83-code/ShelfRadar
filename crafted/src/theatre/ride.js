// The whole ride on the papercraft stage, with the 3D game's story and timing (src/game/sim.js): the
// travellers board at the town's station, the bell and the whistle, out through the forest, the long
// climb, the crawl over the top, the drop, the slide across the frozen lake, the tundra, the brakes,
// and the arrival at the North Pole, where the conductor and the children are waiting. Then the
// curtain, and the next train is at the town again.
//   The line: route cm r -> world (X, Y) with K world units to the cm, the North Pole at the origin.
//   The cars run along it and lean on its slopes; the wheels turn with the distance, the coupling rod
//   and its pins ride the crank pins; cotton steam puffs four times a turn of the drivers.
import * as THREE from 'three';
import { lin } from './stage.js';
import { RideSim, CARIBOU_R, CELEBRATE_AT, COCOA_R, FLYBY_LEN } from './rideSim.js';
import { Cocoa } from './cocoa.js';
import { Finale } from './finale.js';
import { Floor } from './floor.js';
import { SPIRAL_LEN } from './spiral.js';
const SPIRAL_AT = 3744, BRIDGE_AT = 3752;   // once the northern lights are down: the wide shot of the spiral climb, then the high bridge
import { COCOA_TUNE } from '../audio/cocoa_tune.js';
import { R, railTop, skidAt, actAt } from '../world/route.js';

export const K = 8;                       // world units per route cm
const CAPTIONS = {
  depart: 'All aboard!', climb: 'The long climb', summit: 'The summit', 'over-the-edge': 'Over the edge!', ice: 'Frozen lake',
  'back-on-the-rails': 'Back on the rails', tundra: 'Under the northern lights', 'north-pole': 'The North Pole', arrived: 'North Pole!',
  caribou: 'Caribou crossing!', 'caribou-clear': 'All clear', celebrate: 'Merry Christmas!', corkscrew: 'Corkscrew!', creek: 'Over the creek',
  cracking: 'The ice is cracking!', tunnel: 'Into the tunnel!', cocoa: 'Hot cocoa!',
};
const FIRE_COLORS = [[1, 0.86, 0.5], [1, 0.45, 0.4], [0.55, 1, 0.6], [0.5, 0.85, 1], [1, 0.6, 0.95]];
const AUTO_BOARD = 9;                     // once the show has started, the next train leaves by itself after this
const BOARD_START = 0.5, BOARD_GAP = 0.55, BOARD_TIME = 3.1;   // travellers: when each sets off, how long the walk is
const DOOR_PX = 330;                      // the coach's door on the frame
// the bedtime ride (about three minutes): the town, the forest and the first creek; a page turn to the
// tunnel; a page turn to the summit, over the edge, the slide across the lake, the northern lights
// coming down over the camp; a page turn to the North Pole and the celebration. (The long way: all
// of it, six and a quarter minutes.) Each cut: from route cm `at`, the curtain dips, the train is
// set down at `to`, the curtain lifts.
export const CUTS = [{ at: 960, to: 2205 }, { at: 2410, to: 2716 }, { at: 3966, to: 4660 }];   // (the last before the herd is called)
const PAGE_DOWN = 0.4, PAGE_UP = 0.75;     // seconds into a cut: the train moves in the dark, the curtain lifts

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const ease = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class Ride {
  constructor(stage, sound, hooks = {}) {
    this.st = stage; this.snd = sound; this.hooks = hooks;
    // (every whistle, the train's or a tap's, is heard by the animals near the line: startle())
    if (sound && sound.whistle) { const w = sound.whistle.bind(sound); sound.whistle = (...a) => { this.whistled = this.t; return w(...a); }; }
    this.rnd = rng(1224);
    this.sim = new RideSim((n) => this.onEvent(n));
    this.mode = 'bedtime';                 // or 'long'
    this.cutting = null;
  }

  X(r) { return (r - R.STOP) * K; }
  Y(r) { return (railTop(r) - railTop(R.STOP)) * K; }
  rAt(xw) { return (xw - this.XL) / K + R.STOP; }       // world x -> the route cm there

  // build the ride's own pieces; call after stage.build(), before stage.finalize()
  init() {
    const st = this.st, meta = st.data.meta;
    this.wppT = st.wpp(meta.train.z);
    this.DR = meta.train.driver_r;
    this.loco = st.car('loco'); this.coach = st.car('coach');
    this.XL = this.loco.origin.x;
    this.GAP = this.loco.origin.x - this.coach.origin.x;
    st.pathY = (xw) => this.Y(this.rAt(xw));
    // where each set stands on the line (a route cm, a name in route.js's R, or [name, cm after it])
    const at = (v) => (Array.isArray(v) ? R[v[0]] + v[1] : typeof v === 'string' ? R[v] : v);
    this.setAt = {};
    for (const [name, spec] of Object.entries(meta.sets)) {
      const r = at(spec);
      const s = st.set(name);
      s.group.position.set(this.X(r), this.Y(r), 0);
      this.setAt[name] = { r, x: this.X(r) };
    }
    // set pieces drawn along the line bend to it (the plunge's trestle follows the curving drop)
    for (const n of st.nodes.values()) {
      if (!n.bend || n.L.parent) continue;
      const sp = st.sets.get(n.L.set).group.position;
      st.bendSet(n, sp, sp.x + this.XL, n.L.bend.slope || 0);
    }
    // the tunnel: where the loco is inside the mountain
    if (meta.tunnel) this.tunnel = { r0: meta.tunnel[0], r1: meta.tunnel[1] };
    // where each row runs: from / to / gaps along the line, as world x stretches
    for (const row of st.rows) {
      const S = row.L.row;
      if (S.from == null && S.to == null && !(S.gaps && S.gaps.length)) continue;
      const wx = (v) => this.XL + this.X(at(v));
      let iv = [[S.from != null ? wx(S.from) : -Infinity, S.to != null ? wx(S.to) : Infinity]];
      for (const [g0, g1] of S.gaps || []) {
        const a = wx(g0), b = wx(g1), out = [];
        for (const [u, v] of iv) {
          if (b <= u || a >= v) { out.push([u, v]); continue; }
          if (a > u) out.push([u, a]);
          if (b < v) out.push([b, v]);
        }
        iv = out;
      }
      row.allow = iv;
    }
    this.spinners = []; this.cranks = []; this.arms = []; this.bodies = []; this.stars = []; this.flick = []; this.travellers = []; this.anims = []; this.ribbons = []; this.herd = [];
    for (const n of st.nodes.values()) {
      const L = n.L;
      if (L.spin) this.spinners.push(n);
      if (L.crank) this.cranks.push(n);
      if (L.arm) this.arms.push(n);
      if (L.body) this.bodies.push(n);
      if (L.star) this.stars.push(n);
      if (L.flicker) this.flick.push(n);
      if (L.board != null) this.travellers.push(n);
      if (L.anim) this.anims.push(n);
      if (L.ribbon) this.ribbons.push(n);
      if (L.herd) { this.herd.push(n); n.toX = st.world(L.herd.px1, 540, L.herd.z1)[0]; }   // where on screen it ends up, nearer
    }
    // the cars stand level on the level rails: their artwork was drawn level on the frame, which the
    // hero camera's slight look down and to the right turns a little in the scene; fit a line under
    // each car's wheels, turn the car by its tilt and set it down on the rail top
    const railRow = st.rows.find((rw) => rw.L.name === 'L08_track'), RL = railRow.L.rect;
    const railY = railRow.p.cy + railRow.p.h / 2 - ((903 - RL[1]) / (RL[3] - RL[1])) * railRow.p.h;
    for (const [car, names] of [[this.loco, ['loco_trailing', 'loco_driver_0', 'loco_driver_1', 'loco_driver_2', 'loco_pilot']], [this.coach, ['coach_wheel_0', 'coach_wheel_1', 'coach_wheel_2']]]) {
      const pts = names.map((nm) => st.nodes.get(nm)).filter(Boolean).map((nd) => [nd.group.position.x, nd.group.position.y - nd.L.spin.r * this.wppT]);
      const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
      const slope = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
      car.fix = -Math.atan(slope);
      car.lift = railY - (car.origin.y + my - slope * mx);
    }
    // the corkscrew: the track row turns over about its rail line between two points of the line; the
    // cars roll with it; each stilt is cut down to the twisted track over it
    const TW = railRow.L.row.twist;
    if (TW) {
      railRow.twist = { x0: this.XL + this.X(TW.from), x1: this.XL + this.X(TW.to), R: TW.R, ay: TW.axis * railRow.p.h };
      this.twist = { r0: TW.from, r1: TW.to, R: TW.R };
      const h2 = railRow.p.h / 2, ay = railRow.twist.ay;
      for (const n of st.nodes.values()) {
        if (!n.L.stilt) continue;
        const sx = this.setAt[n.L.set].x + n.base.x;
        const ph = (2 * Math.PI * (sx - railRow.twist.x0)) / (railRow.twist.x1 - railRow.twist.x0), cs = Math.cos(ph);
        const lowEdge = Math.min((-h2 - ay) * cs, (h2 - ay) * cs) + ay + TW.R * (1 - cs);    // under the strip, from its middle
        const want = railRow.p.cy + lowEdge - (st.world(0, n.L.stilt.base, n.L.z)[1]);       // ground to there (set-relative)
        const full = st.world(0, n.L.stilt.top, n.L.z)[1] - st.world(0, n.L.stilt.base, n.L.z)[1];
        n.group.scale.y = Math.max(0.06, want / full);
      }
    }
    // the ice giving way: cracks thrown down under the sliding loco, floes breaking off behind it over
    // dark water
    const fxm = (tex, tint, key) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, color: lin(tint), transparent: true, depthWrite: false, opacity: 0 })); m.visible = false; st.root.add(st.add(key, m)); return m; };
    // the cracks and floes lie on the far ice the train slides over (behind the train, in front of that
    // ice): a crack is dark (the water showing through) and shoots out ahead of the loco along the line;
    // floes break off behind the coach and tip into the dark water
    this.ICEZ = -150;
    this.cracks = []; this.floes = [];
    for (let i = 0; i < 10; i++) { const tx = st.tex[meta.fx.cracks[i % meta.fx.cracks.length]]; this.cracks.push({ m: fxm(tx, [0.1, 0.16, 0.34], this.ICEZ + 0.2 + i * 1e-3), tex: tx, alive: false }); }
    for (let i = 0; i < 18; i++) {
      const tx = st.tex[meta.fx.floes[i % meta.fx.floes.length]];
      this.floes.push({ m: fxm(tx, [0.78, 0.84, 1], this.ICEZ + 0.6 + i * 1e-3), hole: fxm(tx, [0.05, 0.08, 0.2], this.ICEZ + 0.1 + i * 1e-3), tex: tx, alive: false });
    }
    this.nextCrack = 0; this.jolt = 0; this.crackI = 0; this.floeI = 0;
    this.iceY = st.world(960, 878, this.ICEZ)[1];  // (world y of the far ice just above the rails, at that depth)
    // pieces flown in from above for one act (the aurora backdrop and its ribbons): where they come in
    // and go out along the line, and how far up they wait (clear of the top of the frame)
    this.flown = [];
    this.skies = st.rows.filter((row) => row.L.row && row.L.row.flyby && !row.L.shadow && !row.child);   // the test flight: one card per elf (skyRide)
    this.skyPick = Math.floor(Math.random() * Math.max(1, this.skies.length));
    // the hidden elf (peekElf), and the animals a whistle startles (startle)
    this.peeks = st.rows.filter((row) => row.L.row && row.L.row.peek && !row.L.shadow && !row.child);   // the elf, or the penguin in the conductor's cap
    this.peek = this.peeks[Math.floor(Math.random() * this.peeks.length)] || null;
    this.peekTree = st.rows.find((row) => row.L.name === 'F21_fir') || null;
    this.peekSpot = null; this.found = false;
    this.startles = [['F27_owl', 'fly'], ['F25_rabbit', 'hop'], ['G_hat_snow', 'blow']]
      .map(([name, how]) => ({ n: st.nodes.get(name), how, t0: null, done: false, alt: how === 'fly' ? st.nodes.get('F27_owl_fly') : null })).filter((s) => s.n);
    for (const s of this.startles) if (s.alt) s.alt.group.visible = false;      // (the owl, wings out: only once it flies)
    // the stage floor behind the line, but where the ground is cut away: the creeks' gorges (route.js
    // CREEKS, the corkscrew over the second), the drop off the crest down to the lake, the lake
    this.floor = new Floor(this, st, [[805, 955, -230], [3765, 3858, -232], [R.EDGE - 10, R.ICE_END + 30]]);
    for (const row of st.rows) {
      const F = row.L.row && row.L.row.fly;
      if (!F || row.child) continue;
      const top = st.world(960, -60, row.L.z)[1], bottom = row.p.cy - row.p.h / 2;
      this.flown.push({ row, rIn: at(F.in), rOut: at(F.out), up: Math.max(0, top - bottom) + 20 });
    }
    this.travellers.sort((a, b) => a.L.board - b.L.board);
    for (const row of st.rows) if (row.L.flicker) this.flick.push({ L: row.L, mats: row.copies.map((c) => c.grp.children[0].children[0].material) });
    // warm light pooling on the platforms, and the headlamp's, which travels with the loco
    this.pools = [
      this.pool('arrive', [1000, 640, 1980, 1060], -100, '#ffb060', 0.2, 0),
      this.pool('arrive', [1400, 520, 1660, 860], -150, '#ffc070', 0.16, 0.1),
      this.pool('depart', [1060, 620, 1900, 1060], -100, '#ffb060', 0.18, 0),
      this.pool('depart', [1120, 500, 1330, 860], -150, '#ffc070', 0.12, 0.08),
      this.pool('loco', [600, 560, 1250, 980], -105, '#ffd38a', 0.12, 0.03),
    ];
    this.pools[this.pools.length - 1].loco = true;
    // the stage's spot: a broad warm pool on the train and the snow round it, carried along with it (the
    // edges of the frame darken: theatre.html's vignette), so the train is the lit thing on the shelf
    this.spot = this.pool('loco', [-420, 330, 1380, 1100], -60, '#ffd7a0', 0.085, 0);
    this.spot.spot = true;
    // steam: the cotton puffs
    this.puffs = [];
    const puffTex = meta.puffs.map((n) => st.tex[n]);
    for (let i = 0; i < 26; i++) {
      const mat = st.material(puffTex[i % puffTex.length], { name: 'steam', tint: [0.8, 0.82, 0.95], opacity: 0, z: -104 }, { relief: 0.3, thick: 0, haze: 0 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      m.visible = false;
      st.root.add(st.add(-104 + i * 0.001, m));
      this.puffs.push({ m, mat, alive: false });
    }
    this.puffTex = puffTex;
    const cw = st.world(meta.train.chimney[0], meta.train.chimney[1] + 8, -104);
    this.chimney = new THREE.Vector3(cw[0] - this.loco.origin.x, cw[1] - this.loco.origin.y, 0);
    const hw = st.world(1150, 880, -104);
    this.cylinder = new THREE.Vector3(hw[0] - this.loco.origin.x, hw[1] - this.loco.origin.y, 0);
    // fireworks for the celebration: glitter stars thrown out from a flash, falling and fading
    this.fire = []; this.flashes = [];
    const starTex = st.tex[meta.fx.star];
    for (let i = 0; i < 84; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: starTex, transparent: true, depthWrite: false, opacity: 0 }));
      m.visible = false;
      st.root.add(st.add(-640 + i * 0.001, m));
      this.fire.push({ m, alive: false });
    }
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: st.blob, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }));
      m.visible = false;
      st.root.add(st.add(-650 + i * 0.001, m));
      this.flashes.push({ m, alive: false });
    }
    // the end of the line: where the camera goes when the town celebrates (the giant tree in view,
    // the station and the train still in the frame), and the tree itself
    const tree = st.nodes.get('N64_giant_tree');
    this.tree = tree;
    if (tree) {
      const fs = this.setAt.np_finale, tx = fs.x + tree.p.cx, top = tree.p.cy + tree.p.h / 2;
      // (solved for the hero frame: the whole tree with its star, the loco at the left, snow to the bottom)
      this.finaleCam = { x: 550, y: 240, z: 950, top, tx, h: tree.p.h };
    }
    this.cele = 0; this.nextBurst = 0;
    // snow: little bits of cotton falling at many depths, everywhere along the line
    this.snow = [];
    const flakeMat = (k) => new THREE.MeshBasicMaterial({ map: puffTex[k], color: lin([0.72, 0.76, 0.92]), transparent: true, depthWrite: false, opacity: 0.9 });
    const mats = [flakeMat(0), flakeMat(1)];
    for (let i = 0; i < 52; i++) {
      const z = this.rnd() < 0.6 ? -380 + this.rnd() * 250 : -90 + this.rnd() * 200;
      const w = st.wpp(z), s = (6 + this.rnd() * 9) * w;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 0.75), mats[i % 2]);
      const [xa] = st.world(-300, 540, z), [xb] = st.world(2220, 540, z);
      const [, ya] = st.world(960, -80, z), [, yb] = st.world(960, 1160, z);
      const f = { m, z, xa, xb, ya, yb, x: xa + this.rnd() * (xb - xa), y: yb + this.rnd() * (ya - yb), v: (16 + this.rnd() * 14) * w, ph: this.rnd() * 6.28, amp: (6 + this.rnd() * 10) * w };
      st.root.add(st.add(z + 0.01, m));
      this.snow.push(f);
    }
    this.t = 0; this.dist = 0; this.lastChuff = 0; this.lastClick = 0; this.idlePuff = 0;
    this.lead = 0; this.camY = null; this.wasMoving = false;
    this.cocoa = new Cocoa(this);          // hot cocoa in the coach (and the children's mugs at the end)
    this.finale = new Finale(this);        // Santa, the toys into his sack, the sleigh across the moon
    this.reset();
  }

  pool(where, rect, z, color, opacity, flicker) {
    const p = this.st.place(rect, z);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h), new THREE.MeshBasicMaterial({ map: this.st.blob, color: new THREE.Color(color), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(p.cx, p.cy, z);
    if (where === 'loco') { m.position.sub(this.loco.origin); this.loco.group.add(m); }
    else this.st.set(where).group.add(m);
    this.st.add(1000 + z * 1e-4, m);
    return { m, opacity, flicker };
  }

  // back to the town: the travellers on the platform, everyone at rest
  reset() {
    this.peekSpot = null; this.found = false; this.saidSpiral = false; this.saidBridge = false; this.spiralT = 0;
    if (this.hooks.spiral) this.hooks.spiral(null);
    for (const s of this.startles || []) {
      s.t0 = null; s.done = false; s.cue = false; s.said = false;
      for (const m of [s.n, s.alt]) if (m) { m.group.visible = m === s.n; m.group.position.copy(m.base); m.group.scale.set(1, 1, 1); m.group.rotation.z = 0; }
    }
    if (this.peeks && this.peeks.length) this.peek = this.peeks[Math.floor(Math.random() * this.peeks.length)];
    for (const n of this.travellers) { n.group.visible = true; n.group.position.copy(n.base); n.group.rotation.z = 0; }
    this.excite = 0.3; this.gesture = 0; this.wave = 0; this.near = 0; this.tExcite = 0.25;
    for (const p of this.puffs) { p.alive = false; p.m.visible = false; }
    for (const n of this.herd || []) { n.group.position.copy(n.base); this.st.reorder(n.group, 0); n.lastDz = 0; }
    for (const f of [...(this.fire || []), ...(this.flashes || [])]) { f.alive = false; f.m.visible = false; }
    this.cele = 0; this.camY = null; this.lead = 0;      // the camera starts again at the town (no swoop as the curtain lifts)
    for (const c of [...(this.cracks || []), ...(this.floes || [])]) { c.alive = false; c.m.visible = false; if (c.hole) c.hole.visible = false; }
    this.nextCrack = 0; this.saidCork = false; this.saidCrack = false; this.saidCreek = false; this.saidTunnel = false; this.wasInT = false;
    if (this.cutting && this.hooks.page) this.hooks.page(false);
    this.cutting = null;
    if (this.cocoa) this.cocoa.reset();
    if (this.finale) this.finale.reset();
  }

  // the bedtime ride's page turns: the curtain dips, the train is set down further along, it lifts
  pageTurn(dt) {
    const sim = this.sim;
    if (!this.cutting) {
      if (this.mode === 'long' || sim.state !== 'run') return;
      const c = CUTS.find((q) => sim.r >= q.at && sim.r < q.to - 1);
      if (!c) return;
      this.cutting = { c, t: 0, jumped: false };
      if (this.hooks.page) this.hooks.page(true);
    }
    const k = this.cutting;
    k.t += dt;
    if (!k.jumped && k.t >= PAGE_DOWN) { k.jumped = true; this.cut(k.c.to); }
    if (k.t >= PAGE_UP) { this.cutting = null; if (this.hooks.page) this.hooks.page(false); }
  }

  // the ride's own beats behind a point of the line (so a jump or a page turn doesn't set them off late)
  passed(r) {
    if (this.twist && this.twist.r0 - 30 < r) this.saidCork = true;
    if (r > 900) this.saidCreek = true;
    if (r > SPIRAL_AT + 5) this.saidSpiral = true;
    if (r > BRIDGE_AT + 20) this.saidBridge = true;
    if (this.tunnel && this.tunnel.r0 - 70 < r) this.saidTunnel = true;
  }

  // set the running train down at r, keeping the story's place: what has happened stays done, and
  // the beats passed over in the dark don't go off late (the corkscrew's caption, the creek's)
  cut(r) {
    const sim = this.sim, done = new Set(sim.done);
    sim.jump(r);
    sim.done = done;
    sim.done.add(actAt(r));                 // (set down in the middle of an act: its title would come late)
    this.dist = (sim.r * K) / this.wppT;
    this.lastChuff = this.dist; this.lastClick = this.dist;
    this.camY = null;
    this.passed(r);
    this.nextRes = 0;                       // bring the new stretch's art onto the GPU now, in the dark
    for (const p of this.puffs) { p.alive = false; p.m.visible = false; }
    this.placeTrain(this.t);
    if (this.hooks.onCut) this.hooks.onCut(r);
  }

  onEvent(name) {
    const s = this.snd;
    if (CAPTIONS[name] && this.hooks.caption) this.hooks.caption(CAPTIONS[name]);
    switch (name) {
      case 'bell': case 'arrival-bell': s.bell(); break;
      case 'whistle': case 'summit': case 'north-pole': s.whistle(true); break;
      case 'back-on-the-rails': s.whistle(false); break;
      case 'brakes': s.squeal(); break;
      case 'arrived': s.hiss(); for (let i = 0; i < 5; i++) this.spawnPuff('hiss'); break;
      case 'tunnel': s.whistle(true); break;
      case 'caribou-brake': s.squeal(); break;
      case 'caribou': s.whistle(false); setTimeout(() => s.whistle(false), 650); break;
      case 'caribou-clear': s.whistle(true); break;
      case 'celebrate': s.bell(6); s.duck(false); this.nextBurst = 1.2; break;   // (the music stays as the music button left it)
      case 'cocoa': if (this.hooks.sfx) this.hooks.sfx.play('sparkle'); break;
      case 'fade': this.hooks.fade && this.hooks.fade(true); break;
      case 'restart': this.reset(); this.hooks.fade && this.hooks.fade(false); break;
      case 'goodnight': if (this.hooks.goodnight) this.hooks.goodnight(true); break;
    }
  }

  // the tap: board the train at the town (false if there is nothing to board)
  board() { return this.sim.board(); }
  whistle() { this.snd.whistle(this.sim.state === 'run'); }
  // after goodnight: another ride after all (the next train waits at the town with its ticket)
  rideAgain() {
    if (this.sim.state !== 'goodnight') return;
    this.sim.start(this.sim.seed + 1);
    if (this.hooks.goodnight) this.hooks.goodnight(false);
    this.onEvent('restart');
  }
  get state() { return this.sim.state; }

  // pictures: jump to a point of the line (state 'arrived' / 'title' / 'wait' for the stations)
  jump(r, state) {
    const sim = this.sim;
    if (this.cutting) { this.cutting = null; if (this.hooks.page) this.hooks.page(false); }   // (a page turn in hand is dropped)
    if (state === 'title') sim.start(sim.seed);
    else if (state === 'wait') { sim.start(sim.seed); sim.board(); }
    else if (state === 'arrived') { sim.jump(R.STOP); sim.r = R.STOP; sim.v = 0; sim.state = 'arrived'; sim.t = 0; for (const a of ['bell', 'whistle', 'brakes', 'north-pole', 'summit', 'over-the-edge', 'back-on-the-rails']) sim.done.add(a); }
    else sim.jump(r);
    this.passed(sim.r);
    this.dist = sim.r * K / this.wppT;
    this.camY = null;
    this.placeTrain(0);
  }

  spawnPuff(kind, strength = 1) {
    const p = this.puffs.find((q) => !q.alive);
    if (!p) return;
    const w = this.st.wpp(-104);
    const k = Math.floor(this.rnd() * this.puffTex.length);
    p.mat.uniforms.map.value = this.puffTex[k];
    p.aspect = this.puffTex[k].image.width / this.puffTex[k].image.height;
    p.alive = true; p.age = 0; p.m.visible = true;
    p.spin = (this.rnd() - 0.5) * 0.3;
    p.m.rotation.z = (this.rnd() - 0.5) * 0.6;
    p.flip = this.rnd() < 0.5 ? -1 : 1;
    const at = (this.loco.group.localToWorld(kind === 'hiss' ? this.cylinder.clone() : this.chimney.clone()));
    p.x = at.x; p.y = at.y;
    const vTrain = this.sim.v * K;
    if (kind === 'hiss') {                // cylinder steam on stopping: low, sideways, quick
      p.vx = (this.rnd() - 0.3) * 140 * w; p.vy = (14 + this.rnd() * 20) * w;
      p.life = 1.8 + this.rnd(); p.s0 = 30 * w; p.s1 = (110 + this.rnd() * 60) * w; p.op = 0.8;
    } else {
      const idle = kind === 'idle';
      p.vx = vTrain * 0.35 - 22 * w; p.vy = (idle ? 70 : 120 + 70 * strength) * w;
      p.life = idle ? 3.2 + this.rnd() : 3.4 + this.rnd() * 1.4;
      p.s0 = (idle ? 26 : 40) * w; p.s1 = (idle ? 120 : 170 + 70 * strength) * w * (0.85 + this.rnd() * 0.3); p.op = idle ? 0.75 : 0.95;
    }
  }

  // the cars on the line: the loco at the sim's r, the coach its length behind along the track
  placeTrain(t) {
    const r = this.sim.r;
    this.placeCar(this.loco, r, t, 0);
    let rc = r - this.GAP / K;
    for (let i = 0; i < 3; i++) {
      const d = Math.hypot(this.X(r) - this.X(rc), this.Y(r) - this.Y(rc));
      rc += (d - this.GAP) / K;
    }
    this.placeCar(this.coach, rc, t, 1.3);
  }

  placeCar(car, s, t, ph) {
    const h = 18;
    const ang = Math.atan2(this.Y(s + h) - this.Y(s - h), 2 * h * K);
    // on the ice the loco has lost the rails: it rocks as it slides
    const ice = smooth(R.BOTTOM + 10, R.BOTTOM + 60, s) * (1 - smooth(R.ICE_END - 60, R.ICE_END - 10, s));
    const sk = (skidAt(s + 2) - skidAt(s - 2)) / 4;
    let roll = 1, up = 0;                          // the corkscrew: rolled over, lifted round the twist
    if (this.twist && s > this.twist.r0 && s < this.twist.r1) {
      roll = Math.cos((2 * Math.PI * (s - this.twist.r0)) / (this.twist.r1 - this.twist.r0));
      up = this.twist.R * (1 - roll);
    }
    car.up = up;
    car.group.position.set(this.XL + this.X(s), car.origin.y + this.Y(s) + (car.lift || 0) + up, 0);   // on the rail top under the car's middle
    car.group.scale.y = Math.abs(roll) < 0.04 ? 0.04 * Math.sign(roll || 1) : roll;
    car.group.rotation.z = ang + (car.fix || 0) + ice * (0.08 * sk + 0.03 * Math.sin(t * 5.2 + ph) + (this.jolt || 0) * Math.sin(t * 31 + ph));
  }

  update(dt) {
    this.t += dt;
    const t = this.t, sim = this.sim, st = this.st;
    sim.endHere = this.mode === 'bedtime';  // (the bedtime ride ends at the North Pole: goodnight)
    if (sim.state === 'wait' && sim.t > 4.9 && this.hooks.artReady && !this.hooks.artReady()) sim.t = 4.9;   // all aboard, waiting on the art
    if (sim.state === 'title' && this.hooks.started && this.hooks.started() && sim.t > AUTO_BOARD) {
      if (this.hooks.autoBoard) this.hooks.autoBoard(); else sim.board();   // (the page punches the ticket first)
    }
    // the spiral climb's wide shot (src/theatre/spiral.js): the curtain dips, the shot plays over it
    // while the train waits, the curtain lifts on the train rolling out onto the high bridge
    if (!this.spiralT && !this.saidSpiral && sim.state === 'run' && sim.r >= SPIRAL_AT && sim.r < SPIRAL_AT + 40) {
      this.saidSpiral = true; this.spiralT = 1e-4;
      if (this.hooks.page) this.hooks.page(true);
      setTimeout(() => this.hooks.caption && this.hooks.caption('Up and round the mountain!'), 700);
    }
    if (this.spiralT) {
      this.spiralT += dt;
      if (this.hooks.spiral) this.hooks.spiral(this.spiralT);
      if (this.spiralT > SPIRAL_LEN) { this.spiralT = 0; if (this.hooks.spiral) this.hooks.spiral(null); if (this.hooks.page) this.hooks.page(false); }
    } else sim.step(dt);
    if (sim.state === 'run' && sim.r > BRIDGE_AT && sim.r < BRIDGE_AT + 60 && !this.saidBridge) { this.saidBridge = true; if (this.hooks.caption) this.hooks.caption('Over the high bridge!'); }
    this.pageTurn(dt);
    const moving = sim.v > 0.05;
    const prev = this.dist;
    this.dist += (sim.v * dt * K) / this.wppT;
    this.placeTrain(t);
    // chuffs: four to a turn of the drivers; idle breaths when standing
    const per = (2 * Math.PI * this.DR) / 4;
    const T = this.tunnel, inT = T && sim.r > T.r0 - 10 && sim.r < T.r1 - 12;   // the chimney is inside the mountain
    if (moving && this.dist - this.lastChuff > per) {
      this.lastChuff = this.dist;
      const s = clamp(0.45 + sim.v / 30, 0.4, 1);
      if (!inT) this.spawnPuff('chuff', s);
      this.snd.chuff(inT ? s * 0.6 : s);
    }
    if (T) {
      if (sim.state === 'run' && sim.r > T.r0 - 70 && !this.saidTunnel) { this.saidTunnel = true; this.onEvent('tunnel'); }
      if (this.wasInT && !inT && sim.r > T.r1 - 13) for (let i = 0; i < 3; i++) this.spawnPuff('chuff', 1);   // out it comes
      this.wasInT = inT;
      const lampIn = sim.r > T.r0 - 22 && sim.r < T.r1 - 22;
      for (const p of this.pools) if (p.loco || p.spot) p.m.visible = !lampIn;
    }
    if (sim.v > 4 && this.dist - this.lastClick > 420) { this.lastClick = this.dist; this.snd.click(); }
    if (!moving && prev === this.dist) {
      this.idlePuff -= dt;
      if (this.idlePuff <= 0) { this.idlePuff = 1.4 + this.rnd() * 0.8; this.spawnPuff('idle'); }
    }
    if (this.snd.setWind) this.snd.setWind(clamp(sim.v / 43, 0, 1));
    if (this.twist && sim.state === 'run' && sim.r > this.twist.r0 - 30 && !this.saidCork) { this.saidCork = true; this.onEvent('corkscrew'); }
    if (sim.state === 'run' && sim.r > 800 && sim.r < 900 && !this.saidCreek) { this.saidCreek = true; this.onEvent('creek'); }
    this.iceBreak(dt, t);
    // ---- the people: the travellers at the town, the conductor and the children at the North Pole ----
    const toGo = R.STOP - sim.r;
    const night = sim.state === 'goodnight';
    this.near = sim.state === 'run' ? clamp(1 - toGo / 420, 0, 1) : sim.state === 'arrived' || sim.state === 'fade' || night ? 1 : 0;
    const arrived = sim.state === 'arrived' || sim.state === 'fade' || night;
    const eT = night ? 0.15 : sim.state === 'wait' ? 1 : arrived ? (sim.t < 6 ? 1 : 0.45) : sim.state === 'run' ? 0.3 + 0.7 * this.near : 0.3;
    this.excite = ease(this.excite, eT, Math.min(1, dt * 2));
    this.gesture = ease(this.gesture, arrived || this.near > 0.7 ? 1 : 0, Math.min(1, dt * 1.6));
    this.wave = ease(this.wave, arrived && sim.t > 4 ? 1 : 0, Math.min(1, dt * 2));
    this.boarding(sim.state === 'wait' ? sim.t : sim.state === 'title' ? -1 : 99);
    this.alighting(arrived ? (sim.state === 'arrived' ? sim.t : 99) : -1, t);
    this.crossing(sim.crossed ? 99 : sim.waitT, t);
    const celebrating = (sim.state === 'arrived' && sim.t > CELEBRATE_AT) || sim.state === 'fade';
    this.cele = ease(this.cele, night ? 0.3 : celebrating ? 1 : 0, Math.min(1, dt * (night ? 0.4 : 1.5)));   // (goodnight: the town quietens)
    this.fireworks(dt, sim.state === 'arrived' && sim.t > 19 && sim.t < 27);   // (once Santa rings his bell: before that, the toys)
    this.apply(t);
    // the cocoa song while the cocoa's out (then the theme again, from its top)
    const cocoaOn = sim.cocoaT != null && sim.cocoaT < 17;
    if (cocoaOn !== !!this.cocoaSong && this.snd.setTune) {     // (the grown-ups' own song if they chose one, else ours)
      this.cocoaSong = cocoaOn;
      if (cocoaOn) { if (!(this.snd.playTrack && this.snd.playTrack())) this.snd.setTune(COCOA_TUNE); }
      else { if (this.snd.stopTrack) this.snd.stopTrack(); this.snd.setTune(null); }
    }
    if (this.cocoa) { this.cocoa.update(dt, t); this.cocoa.kids(arrived && (sim.state === 'fade' || sim.t > 1.5)); }
    if (this.finale) this.finale.update(dt, t);
    if (this.cele > 0.5 && this.hooks.sfx && (this.nextJingle = (this.nextJingle ?? 2) - dt) <= 0) {   // Santa's team stamps, its bells ring
      this.nextJingle = 3.2 + this.rnd() * 2; this.hooks.sfx.play('jingle');
    }   // (the children greet the train with a mug each)
    // ---- steam ----
    for (const p of this.puffs) {
      if (!p.alive) continue;
      p.age += dt;
      const u = p.age / p.life;
      if (u >= 1) { p.alive = false; p.m.visible = false; continue; }
      p.vy *= Math.exp(-dt * 0.55);
      p.vx *= Math.exp(-dt * 1.1);
      p.x += p.vx * dt; p.y += p.vy * dt;
      const s = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u));
      p.m.scale.set(s * p.flip, s / p.aspect, 1);
      p.m.position.set(p.x, p.y, p.m.position.z || -104);
      p.m.rotation.z += p.spin * dt;
      p.mat.uniforms.opacity.value = p.op * Math.min(1, p.age / 0.25) * (u > 0.5 ? 1 - (u - 0.5) / 0.5 : 1);
    }
  }

  // on the lake: every so often a crack shoots out under the loco with a report; a moment later, once
  // the coach is over it, the ice there breaks into floes that tip and settle into the dark water
  iceBreak(dt, t) {
    const sim = this.sim, w = this.st.wpp(this.ICEZ);
    this.jolt *= Math.exp(-dt * 5);
    const onIce = sim.state === 'run' && sim.r > R.BOTTOM + 25 && sim.r < R.ICE_END - 45;
    if (onIce && sim.r > this.nextCrack) {
      if (!this.saidCrack) { this.saidCrack = true; this.onEvent('cracking'); }
      this.nextCrack = sim.r + 30 + this.rnd() * 26;
      const c = this.cracks[this.crackI++ % this.cracks.length];
      const x0 = this.loco.group.position.x + (120 + this.rnd() * 80) * w, len = (520 + this.rnd() * 360) * w;   // from the loco's nose, ahead: the train runs onto it
      Object.assign(c, { alive: true, age: 0, x0, x: x0 + len / 2, len, h: 1.15 * len * c.tex.image.height / c.tex.image.width, flip: this.rnd() < 0.5 ? -1 : 1, broke: false });
      c.m.material.map = c.tex; c.m.visible = true; c.m.rotation.z = (this.rnd() - 0.5) * 0.12;
      this.jolt = 0.05;
      const S = this.snd;
      if (S.ctx) { S.noiseBurst(S.ctx.currentTime, 0.06, 2800, 3, 0.45); S.noiseBurst(S.ctx.currentTime + 0.02, 0.3, 160, 1, 0.35, 'lowpass'); }
    }
    for (const c of this.cracks) {
      if (!c.alive) continue;
      c.age += dt;
      const g = Math.min(1, c.age / 0.3);              // it shoots out, then (long behind the train) fades
      if (c.age > 14) { c.alive = false; c.m.visible = false; continue; }
      c.m.position.set(c.x0 + (c.len * g) / 2, this.iceY + this.st.pathY(c.x), this.ICEZ + 0.2); c.m.scale.set(c.len * g * c.flip, c.h, 1); c.m.material.opacity = 0.9 * Math.min(1, (14 - c.age) / 2);   // (it shoots out from its start)
      if (!c.broke && this.coach.group.position.x > c.x - 120 * w) {   // the ice gives way as the coach goes over
        c.broke = true;
        for (let k = 0; k < 2 + Math.floor(this.rnd() * 2); k++) {
          const f = this.floes[this.floeI++ % this.floes.length];
          const sz = (300 + this.rnd() * 160) * w;
          const fx_ = c.x + (this.rnd() - 0.5) * c.len * 0.8;
          Object.assign(f, { alive: true, age: 0, x: fx_, y: this.iceY + this.st.pathY(fx_) - (this.rnd() * 10) * w, sz, tilt: (this.rnd() < 0.5 ? -1 : 1) * (0.14 + this.rnd() * 0.22), sink: (14 + this.rnd() * 26) * w, ph: this.rnd() * 6 });
          f.m.visible = true; f.hole.visible = true;
          if (this.snd.ctx) this.snd.noiseBurst(this.snd.ctx.currentTime + 0.05 * k, 0.4, 420, 0.8, 0.22, 'lowpass');
        }
        this.spawnPuff('hiss'); this.puffs.forEach((p) => { if (p.alive && p.age === 0) { p.x = c.x; p.y = this.iceY + this.st.pathY(c.x); } });
      }
    }
    for (const f of this.floes) {
      if (!f.alive) continue;
      f.age += dt;
      const u = Math.min(1, f.age / 1.4), e = u * u * (3 - 2 * u);
      const asp = f.tex.image.height / f.tex.image.width;
      const bob = Math.sin(t * 1.6 + f.ph) * 2 * w * e;
      f.m.position.set(f.x, f.y - f.sink * e + bob, this.ICEZ + 0.6); f.m.scale.set(f.sz, f.sz * asp, 1);
      f.m.rotation.z = f.tilt * e + 0.02 * Math.sin(t * 1.3 + f.ph) * e; f.m.material.opacity = 1;
      f.hole.position.set(f.x, f.y - 4 * w, this.ICEZ + 0.1); f.hole.scale.set(f.sz * 1.15, f.sz * asp * 1.1, 1); f.hole.material.opacity = 0.92 * Math.min(1, f.age / 0.4);
    }
  }

  // the caribou cross the line while the train waits: each walks from the far side, over the rails,
  // to the near snow, nearer the lens (bigger) as it comes; drawn in front of the train once past it
  crossing(tc, t) {
    for (const n of this.herd) {
      const H = n.L.herd, w = this.st.wpp(-100);
      const u = clamp((tc - (0.4 + H.k * 0.75)) / 4.4, 0, 1), e = u * u * (3 - 2 * u);
      const z = n.L.z + (H.z1 - n.L.z) * e;
      n.group.position.set(n.base.x + (n.toX - n.base.x) * e, n.base.y + (u > 0 && u < 1 ? Math.abs(Math.sin(t * 7 + H.k)) * 3 * w : 0), z);
      n.group.rotation.z = u > 0 && u < 1 ? 0.03 * Math.sin(t * 7 + H.k) : 0.012 * Math.sin(t * 0.8 + H.k);
      if (n.lastDz !== z - n.L.z) { this.st.reorder(n.group, z - n.L.z); n.lastDz = z - n.L.z; }
    }
  }

  // the celebration's fireworks: a flash, then glitter stars thrown out, falling and fading
  fireworks(dt, on) {
    if (on && (this.nextBurst -= dt) <= 0 && this.tree) {
      this.nextBurst = 0.45 + this.rnd() * 0.5;
      const fs = this.setAt.np_finale, w = this.st.wpp(-640);
      const F = this.finaleCam, side = this.rnd() < 0.5 ? -1 : 1;
      const cx = fs.x + F.tx + side * (0.35 + this.rnd() * 0.5) * F.h * 0.6, cy = F.top - (0.02 + this.rnd() * 0.3) * F.h;
      const col = FIRE_COLORS[Math.floor(this.rnd() * FIRE_COLORS.length)];
      const n = 12 + Math.floor(this.rnd() * 6);
      for (let i = 0; i < n; i++) {
        const f = this.fire.find((q) => !q.alive);
        if (!f) break;
        const a = (i / n) * Math.PI * 2 + this.rnd() * 0.3, sp = (230 + this.rnd() * 130) * w * 2.6;
        Object.assign(f, { alive: true, age: 0, life: 1.5 + this.rnd() * 0.8, x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, spin: (this.rnd() - 0.5) * 8, s: (110 + this.rnd() * 60) * w });
        f.m.material.color.copy(lin(col)); f.m.visible = true; f.m.position.set(cx, cy, -640);
      }
      const fl = this.hooks.reducedMotion ? null : this.flashes.find((q) => !q.alive);
      if (fl) { Object.assign(fl, { alive: true, age: 0, x: cx, y: cy, s: 900 * w }); fl.m.material.color.copy(lin(col)); fl.m.visible = true; }
      if (this.snd.ctx) this.snd.noiseBurst(this.snd.ctx.currentTime, 0.16, 500 + this.rnd() * 300, 1.4, 0.28);
    }
    const g = this.st.wpp(-640) * 300;
    for (const f of this.fire) {
      if (!f.alive) continue;
      f.age += dt;
      const u = f.age / f.life;
      if (u >= 1) { f.alive = false; f.m.visible = false; continue; }
      f.vx *= Math.exp(-dt * 1.6); f.vy = f.vy * Math.exp(-dt * 1.6) - g * dt;
      f.x += f.vx * dt; f.y += f.vy * dt;
      const s = f.s * (1 - 0.5 * u);
      f.m.position.set(f.x, f.y, -640); f.m.scale.set(s, s, 1); f.m.rotation.z += f.spin * dt;
      f.m.material.opacity = Math.min(1, f.age / 0.08) * (u > 0.55 ? 1 - (u - 0.55) / 0.45 : 1);
    }
    for (const f of this.flashes) {
      if (!f.alive) continue;
      f.age += dt;
      if (f.age > 0.5) { f.alive = false; f.m.visible = false; continue; }
      const s = f.s * (0.4 + f.age * 2.4);
      f.m.position.set(f.x, f.y, -650); f.m.scale.set(s, s, 1); f.m.material.opacity = 0.55 * (1 - f.age / 0.5);
    }
  }

  // the travellers walk (a hop at a time) to the coach's door and climb in behind the train
  boarding(tw) {
    const st = this.st;
    for (const n of this.travellers) {
      const k = n.L.board;
      const t0 = BOARD_START + k * BOARD_GAP;
      if (tw < 0) { n.group.visible = true; n.group.position.copy(n.base); continue; }
      const u = clamp((tw - t0) / BOARD_TIME, 0, 1);
      const w = st.wpp(n.L.z);
      const door = st.world(DOOR_PX, 540, n.L.z)[0];
      const span = n.base.x - door;
      n.walk = u;
      n.group.position.x = n.base.x - span * u;
      n.group.position.y = n.base.y + (u > 0 && u < 1 ? Math.abs(Math.sin(u * Math.PI * 9)) * 9 * w : 0);
      n.group.visible = u < 1;
    }
  }

  // at the North Pole: the conductor steps down from the coach first, then the two children (with the
  // cocoa they had on the train); before the train is in, the platform is empty
  alighting(ta, t) {
    const st = this.st;
    if (!this.alight) {
      const order = ['conductor', 'child_red', 'child_green', 'child_mustard', 'child_blue'];
      this.alight = this.bodies.filter((n) => n.L.set === 'arrive' && order.includes(n.L.body)).sort((a, b) => order.indexOf(a.L.body) - order.indexOf(b.L.body));
    }
    this.alight.forEach((n, k) => {
      if (ta < 0) { n.group.visible = false; n.walk = 0; return; }
      const t0 = 0.5 + k * 0.6, u = clamp((ta - t0) / 2.4, 0, 1), w = st.wpp(n.L.z);
      const door = st.world(DOOR_PX, 540, n.L.z)[0];
      const e = u * u * (3 - 2 * u);
      n.group.visible = ta >= t0;
      n.walk = u;
      n.group.position.x = door + (n.base.x - door) * e;
      if (u > 0 && u < 1) n.group.position.y = n.base.y + Math.abs(Math.sin(u * Math.PI * 8)) * 9 * w;
    });
  }

  // place every moving piece for the current distance and time
  apply(t) {
    const phi = -this.dist / this.DR;                  // the drivers' turn
    for (const n of this.spinners) n.group.rotation.z = -this.dist / n.L.spin.r;
    for (const n of this.cranks) {                     // the rod and pins ride the crank pins
      const w = this.wppT, px = n.L.crank.p0[0] * w, py = -n.L.crank.p0[1] * w;
      const c = Math.cos(phi), s = Math.sin(phi);
      n.group.position.x = n.base.x + (px * c - py * s - px);
      n.group.position.y = n.base.y + (px * s + py * c - py);
    }
    for (const p of this.pools) if (p.flicker) p.m.material.opacity = p.opacity * (1 + p.flicker * (Math.sin(t * 11) * 0.6 + Math.sin(t * 23.7) * 0.4));
    const trav = (who) => this.travellers.find((n) => n.L.body === who);
    for (const n of this.arms) {
      const A = n.L.arm, R0 = A.rest;
      let a = R0;
      if (A.who === 'conductor') {
        if (A.side === 'L') a = R0 - 26 * this.gesture + this.wave * (12 * Math.sin(t * 5) - 6) + 2 * Math.sin(t * 1.1);
        else a = R0 + 2.5 * Math.sin(t * 1.6) + this.wave * 4 * Math.sin(t * 3.1);
      } else if (A.who.startsWith('child')) {
        const ph = A.who === 'child_red' ? 0 : 1.9, sgn = A.side === 'L' ? 1 : -1;
        const ex = this.near > 0 ? this.excite : 0.25;
        a = R0 + sgn * ex * (6 + 13 * Math.sin(t * 7 + ph + (A.side === 'L' ? 0 : 0.8)));
      } else if (A.who.startsWith('elf')) {            // the elves wave the train by (the winking one keeps pointing)
        const ex = this.elfExcite(n), ph = (A.who.length * 1.7) % 6.28, sgn = A.side === 'L' ? 1 : -1;
        if (A.who === 'elf_wink' && A.side === 'L') a = R0 + 3 * Math.sin(t * 2 + ph);
        else a = R0 + sgn * (2 + ex * (10 + 16 * Math.sin(t * (5 + 3 * ex) + ph + (A.side === 'L' ? 0 : 1.1))));
      } else {                                         // the travellers: wave goodbye with the raised hand
        const ph = { lady: 0, gentleman: 2.1, grandma: 4.2 }[A.who] || 0;
        const walking = (trav(A.who) || {}).walk || 0;
        const ex = this.sim.state === 'wait' || (this.sim.state === 'run' && this.sim.r < 420) ? 1 : 0.35;
        a = A.side === 'L' ? R0 + ex * (7 + 11 * Math.sin(t * (4 + ex * 3) + ph)) : R0 + (walking > 0 && walking < 1 ? 14 * Math.sin(t * 9 + ph) : 2 * Math.sin(t * 1.3 + ph));
      }
      n.group.rotation.z = (a * Math.PI) / 180;
    }
    for (const n of this.bodies) {
      const who = n.L.body, w = this.st.wpp(n.L.z);
      if (who === 'conductor') { n.group.rotation.z = 0.007 * Math.sin(t * 0.9); continue; }
      if (who.startsWith('child')) {
        const ph = who === 'child_red' ? 0 : 2.3, ex = this.near > 0 ? this.excite : 0.2;
        n.group.position.y = n.base.y + ex * Math.abs(Math.sin(t * 5.5 + ph)) * 5 * w;
        n.group.rotation.z = ex * 0.025 * Math.sin(t * 2.75 + ph);
        continue;
      }
      if (who.startsWith('elf')) {                     // and hop for joy as it passes
        const ex = this.elfExcite(n), ph = (who.length * 2.3) % 6.28;
        n.group.position.y = n.base.y + ex * Math.abs(Math.sin(t * 6 + ph)) * 7 * w;
        n.group.rotation.z = (0.01 + ex * 0.03) * Math.sin(t * 3 + ph);
        continue;
      }
      const ph = { lady: 0.4, gentleman: 1.7, grandma: 3.1 }[who] || 0;
      if (!(n.walk > 0 && n.walk < 1)) n.group.rotation.z = 0.012 * Math.sin(t * 1.1 + ph);
      else n.group.rotation.z = 0.05 * Math.sin(t * 9 + ph);
    }
    for (const n of this.anims) {                    // the lake folk: skaters glide, the bear plods, seals bob
      const A = n.L.anim, w = this.st.wpp(n.L.z);
      if (A.skate) {
        const s = A.skate, a = t * s.speed + s.phase;
        n.group.position.x = n.base.x + s.amp * w * Math.sin(a);
        n.group.position.y = n.base.y + Math.abs(Math.sin(a * 4)) * 1.5 * w;
        n.group.scale.x = Math.cos(a) >= 0 ? 1 : -1;
        n.group.rotation.z = -0.07 * Math.cos(a) * n.group.scale.x;
      } else if (A.walk) {
        const s = A.walk, per = (2 * s.span) / s.speed, tt = t + ((s.phase || 0) / 6.283) * per, u = ((tt % per) + per) % per / per;
        const tri = u < 0.5 ? u * 2 : 2 - u * 2;
        n.group.position.x = n.base.x + (tri - 0.5) * s.span * w;
        n.group.position.y = n.base.y + Math.abs(Math.sin(t * 3.2)) * 2.5 * w;
        n.group.scale.x = u < 0.5 ? 1 : -1;
        n.group.rotation.z = 0.012 * Math.sin(t * 6.4);
      } else if (A.hop) {                            // the rabbit: hops to and fro
        const s = A.hop, per = 2 / s.speed, u = ((t % per) + per) % per / per, tri = u < 0.5 ? u * 2 : 2 - u * 2;
        const hops = Math.abs(Math.sin(t * 5.2));
        n.group.position.x = n.base.x + (tri - 0.5) * s.span * w;
        n.group.position.y = n.base.y + hops * 16 * w;
        n.group.scale.x = u < 0.5 ? 1 : -1;
        n.group.rotation.z = 0.08 * Math.cos(t * 5.2) * (u < 0.5 ? 1 : -1);
      } else if (A.sway) {                           // a felt flag on its pole: the wind tugs it
        n.group.rotation.z = 0.025 * Math.sin(t * 1.3 + A.sway.phase) + 0.012 * Math.sin(t * 3.7);
        n.card.scale.x = 1 + 0.03 * Math.sin(t * 5.1);
      } else if (A.graze) {                          // the deer: head down to the snow now and then
        const g = Math.max(0, Math.sin(t * 0.6 + A.graze.phase));
        n.group.rotation.z = -0.05 * g * g;
        n.group.position.y = n.base.y - 3 * w * g * g;
      } else if (A.bob) {
        const a = t * 1.7 + A.bob.phase;
        n.group.position.y = n.base.y + Math.abs(Math.sin(a)) * 3 * w;
        n.group.rotation.z = 0.04 * Math.sin(a);
      }
    }
    for (const n of this.ribbons) {                  // cellophane on a thread: it sways and slowly turns
      const ph = n.L.ribbon.phase;
      n.group.rotation.z = 0.035 * Math.sin(t * 0.45 + ph) + 0.01 * Math.sin(t * 1.3 + ph * 2);
      n.card.scale.x = 0.8 + 0.2 * Math.sin(t * 0.7 + ph * 1.7);
    }
    for (const n of this.stars) {
      const ph = n.L.star.phase;
      n.group.rotation.z = 0.03 * Math.sin(t * 0.5 + ph) + 0.008 * Math.sin(t * 1.27 + ph * 1.3);
    }
    for (const n of this.flick) {
      const k = n.L.name.length;
      const boost = n.L.name.startsWith('N64_giant') ? 1 + this.cele * (0.5 + 0.5 * Math.sin(t * 6 + k)) : 1;
      const f = boost * (n.L.opacity ?? 1) * (1 + n.L.flicker * (Math.sin(t * 11 + k) * 0.6 + Math.sin(t * 23.7 + k * 3) * 0.4));
      if (n.mats) for (const m of n.mats) m.opacity = f;
      else n.mat.opacity = f;
    }
  }

  // how excited an elf is: most when the train is passing in front of the workshop
  elfExcite(n) {
    if (n.L.set === 'np_finale') return 0.35 + 0.65 * this.cele;
    const a = this.setAt[n.L.set];
    return a ? clamp(1 - Math.abs(this.sim.r - (a.r + 30)) / 150, 0, 1) : 0;
  }

  // where the camera should be, as an offset from the hero view; and the frame x to mind on a narrow screen
  view(dt) {
    const sim = this.sim, lo = this.loco;
    const dx = lo.group.position.x - lo.origin.x, dy = lo.group.position.y - lo.origin.y - (lo.lift || 0) - (lo.up || 0) * 0.5;   // through the corkscrew, the camera holds the middle
    const lt = sim.state === 'run' ? clamp(sim.v * K * 0.5, 0, 230) * smooth(0, 60, R.STOP - sim.r) : 0;
    this.lead = ease(this.lead, lt, Math.min(1, dt * 0.9));
    // over the creeks the camera dips to look down into them
    const bump = (c, half) => smooth(c - half - 70, c - half + 10, sim.r) * (1 - smooth(c + half - 10, c + half + 70, sim.r));
    const PL = this.st.data.meta.plunge, pc = PL ? (PL[0] + PL[1]) / 2 : 0, ph = PL ? (PL[1] - PL[0]) / 2 : 0;
    const dip = sim.state === 'run' ? 80 * bump(880, 46) + 45 * bump(3800, 60) + (PL ? 90 * bump(pc, ph) : 0) : 0;   // look down into the creek, the high bridge's gorge and the plunge gorge
    this.camY = this.camY == null ? dy - dip : ease(this.camY, dy - dip, Math.min(1, dt * 2.4));
    const w = this.wppT;
    let focus;
    if (sim.state === 'title') focus = 1580;                     // the name board and the travellers
    else if (sim.state === 'wait') {                              // follow the travellers to the coach's door
      const u = this.travellers.length ? this.travellers.reduce((a, n) => a + (n.walk || 0), 0) / this.travellers.length : 0;
      focus = 1580 - (1580 - 760) * u;
    }
    else if (sim.state === 'arrived' || sim.state === 'fade' || sim.state === 'goodnight') focus = 1480 - 500 * Math.max(this.cele, sim.state === 'goodnight' ? 1 : 0);
    else if (sim.state === 'run' && !sim.crossed && sim.r > CARIBOU_R - 60) focus = 1560;   // the herd crossing
    else focus = 926 + this.lead / w + 120;
    // the celebration: the camera draws back and up and along to the giant tree at the end of the line
    const F = this.finaleCam, k = F ? (sim.state === 'fade' || sim.state === 'goodnight' ? 1 : sim.state === 'arrived' ? smooth(CELEBRATE_AT, CELEBRATE_AT + 6, sim.t) : 0) : 0;
    // goodnight: the camera slowly rises; the town and the tree slide down out of the frame and leave the
    // moon and the stars (they hang from the fly, so they stay)
    // (a tall screen sees more of the stage above and below, so it rises further to clear the presents)
    const tall = typeof innerWidth === 'number' ? Math.max(1, 1.1 * innerHeight / innerWidth) : 1;
    const rise = sim.state === 'goodnight' ? 260 * tall * smooth(1, 18, sim.t) : 0;
    let focusT = null;                                   // narrow screens, celebrating: turn to the giant tree
    if (F && k > 0.05) {
      const p = this.tree.group.getWorldPosition(new THREE.Vector3());
      const b = this.finale ? this.finale.focus() : 0;     // (while the toys go into the sack, toward the sack)
      if (b > 0) p.lerp(this.finale.sackOpen.card.getWorldPosition(new THREE.Vector3()), b);
      focusT = { x: p.x, z: p.z, k };
    }
    const cocoa = this.cocoa ? this.cocoa.view() : null;   // in close on the coach while the cocoa is out
    return { x: dx + this.lead + (F ? F.x * k : 0), y: this.camY + (F ? F.y * k : 0) + rise, z: F ? F.z * k : 0, focus, focusT, cocoa };
  }

  // the snow stays put in the world while the camera moves: flakes wrap round the view
  snowfall(dt, cx, cy) {
    const t = this.t;
    for (const f of this.snow) {
      f.y -= f.v * dt;
      const W = f.xb - f.xa, H = f.ya - f.yb;
      if (f.y < f.yb + cy) f.y += H; else if (f.y > f.ya + cy) f.y -= H;
      if (f.x < f.xa + cx) f.x += W; else if (f.x > f.xb + cx) f.x -= W;
      f.m.position.set(f.x + Math.sin(t * 0.7 + f.ph) * f.amp, f.y, f.z);
      f.m.rotation.z = Math.sin(t * 0.9 + f.ph) * 0.6;
    }
  }

  // the contact shadows of the pieces on the stage floor (Stage.ground()): each on the felt under its
  // piece's feet, wherever the piece has got to (the caribou crossing, an elf hopping, a toy flying into
  // the sack: the shadow stays on the snow and fades as the piece rises)
  contacts(cx) {
    const C = this.st.contacts;
    if (!C) return;
    const v = this._cv || (this._cv = new THREE.Vector3());
    for (const c of C) {
      const n = c.n, m = n.card.children[0], cs = c.cs;
      let shown = m.visible && m.material.visible !== false;
      for (let o = n.group; shown && o; o = o.parent) shown = o.visible;
      if (!shown) { cs.visible = false; continue; }
      m.updateWorldMatrix(true, false);
      v.set(c.dx, -n.p.h / 2 + (n.L.foot || 0) * n.p.h, 0).applyMatrix4(m.matrixWorld);
      if (Math.abs(v.x - cx) > 4000) { cs.visible = false; continue; }
      const fy = this.floor.heightAt(v.x, v.z);
      const up = fy == null ? Infinity : v.y - fy;
      if (!(up > -12 && up < 40)) { cs.visible = false; continue; }
      cs.visible = true;
      cs.position.set(v.x + 3, fy + 1.5, v.z + 2);   // (centred on the feet: the camera sees the felt almost edge-on, and only in front of them)   // (a little over the felt: its grid bends between rows)
      cs.material.opacity = 0.72 * Math.min(1, 1 - Math.max(0, up) / 40);
      cs.scale.setScalar(1 + Math.max(0, up) / 80);
    }
  }

  // the camera is at (cx, cy) from the hero view: the rows follow, far sets are put away
  stageFor(cx, cy, cz = 0) {
    this.st.placeRows(cx, cy, cz);
    this.floor.update(cx);
    this.contacts(cx);
    // textures: keep the stretch of line round the camera on the GPU, free the rest (checked a few
    // times a second; sets and rows come into range well before they come into view)
    if (this.hooks.renderer && (this.nextRes == null || this.t >= this.nextRes)) {
      this.nextRes = this.t + 0.3;
      const act = new Set();
      for (const [name, a] of Object.entries(this.setAt)) if (Math.abs(cx - a.x) < 5200) act.add('set:' + name);
      if (this.sim.cocoaT != null || Math.abs(this.sim.r - COCOA_R) < 450) act.add('cocoa');   // (the coach's inside)
      for (const row of this.st.rows) {
        if (!row.allow) continue;
        if (row.allow.some(([a, b]) => cx + 6500 > a && cx - 6500 < b)) act.add('row:' + (row.L.row.id || row.L.name));
      }
      this.st.residency(act, this.hooks.renderer);
    }
    const r = this.sim.r, L = 90;                  // flown pieces: down over L cm of the line, up again at the end
    for (const f of this.flown) {
      const k = smooth(f.rIn, f.rIn + L, r) * (1 - smooth(f.rOut - L, f.rOut, r));
      const c = f.row.copies[0];
      c.grp.visible = k > 0.002;
      c.grp.position.y += (1 - k) * f.up;
    }
    for (const [name, a] of Object.entries(this.setAt)) this.st.sets.get(name).group.visible = Math.abs(cx - a.x) < 4200;
    this.skyRide();
  }

  // the surprise on the tundra: while the train crawls, an elf takes Santa's sleigh out for a test
  // flight under the northern lights, in front of the far mountains. It rises from behind the trees on
  // the left, wobbling (a learner), glides over the train, loops the loop right in the middle, and
  // dashes off up to the right; bells all the way, a glitter trail off the runners, the train whistles.
  // (The card follows the camera like the aurora, so its path is on the frame: frame px from its place
  // at (960, 300).)
  skyRide() {
    if (!this.skies.length) return;
    const T = this.sim.flyT, on = T != null && T > 0 && T < FLYBY_LEN;
    if (on && this.skyLast == null) this.skyPick = (this.skyPick + 1) % this.skies.length;   // (the next elf's turn)
    this.skies.forEach((r, i) => { r.copies[0].grp.visible = on && i === this.skyPick; });
    this.peekElf();
    this.startle();
    this.mittens();
    if (!on) { this.skyLast = null; return; }
    const row = this.skies[this.skyPick], c = row.copies[0];
    const ease = (v) => v + (0.7 * Math.sin(2 * Math.PI * v)) / (2 * Math.PI);   // quick at the ends, slow in the middle
    const at = (v) => { const k = ease(v); return [-700 + 3320 * k, 540 - 360 * k - 40 * Math.sin(Math.PI * k)]; };
    const u = T / FLYBY_LEN, [fx, fy] = at(u), [gx, gy] = at(Math.min(1, u + 0.01));
    const w = this.st.wpp(row.L.z), t = this.t;
    const L0 = 0.44, L1 = 0.62, lp = clamp((u - L0) / (L1 - L0), 0, 1), th = 2 * Math.PI * (lp * lp * (3 - 2 * lp)), RL = 130;   // the loop
    const lx = lp > 0 && lp < 1 ? Math.sin(th) * RL : 0, ly = lp > 0 && lp < 1 ? (1 - Math.cos(th)) * RL : 0;
    c.grp.position.x += (fx - 960 + lx) * w;
    c.grp.position.y -= (fy - 300 - ly + 7 * Math.sin(t * 5) + 5 * Math.sin(t * 13)) * w;
    c.grp.rotation.z = 0.8 * Math.atan2(-(gy - fy), gx - fx) + 0.06 * Math.sin(t * 4.3) + 0.04 * Math.sin(t * 9.1) + th;   // (wobbling)
    const L = this.skyLast ?? 0, passed = (m) => L < m && T >= m, S = this.hooks.sfx;
    if (S && T > 1 && T < FLYBY_LEN - 1 && (this.skyJ = (this.skyJ ?? 0) - (T - L)) <= 0) { this.skyJ = 0.9; S.play('jingle'); }
    if (passed(2.2) && this.hooks.caption) this.hooks.caption('An elf on a test flight!');
    if (passed(FLYBY_LEN * L0 + 0.3) && S) S.play('boing');
    if (passed(FLYBY_LEN * L1) && this.hooks.caption) this.hooks.caption('Loop-the-loop!');
    if (passed(4.0) || passed(4.65)) this.snd.whistle(false);      // the train says hello
    if (this.hooks.sparkle && (this.skyTrail = (this.skyTrail ?? 0) - (T - L)) <= 0) {
      this.skyTrail = 0.08;
      c.grp.updateMatrixWorld();
      this.hooks.sparkle(c.grp.localToWorld(new THREE.Vector3(-0.42 * row.p.w, -0.34 * row.p.h, 0)), 2);
    }
    this.skyLast = T;
  }

  // the hidden elf: each ride behind a different fir in the first stretch of the forest (both rides
  // pass it), peeking round the trunk now and then; a tap finds him: he hops out and waves, and stays
  // out for the rest of the ride
  peekElf() {
    const row = this.peek, tree = this.peekTree;
    for (const r of this.peeks || []) if (r !== row) r.copies[0].grp.visible = false;   // (one friend hides each ride)
    if (!row || !tree) return;
    const c = row.copies[0], st = this.st;
    if (this.peekSpot == null) {                 // once the forest is on screen: a fir that's drawn, a little ahead of the train
      const r0 = this.sim.r, cam = this.hooks.camera;
      if (r0 < 180 || r0 > 560 || !cam) { c.grp.visible = false; return; }
      const w0 = st.wpp(tree.L.z), ahead = tree.copies.filter((k) => k.grp.visible && k.grp.position.x > cam.position.x + 250 * w0 && k.grp.position.x < cam.position.x + 900 * w0);
      if (!ahead.length) { c.grp.visible = false; return; }
      this.peekSpot = ahead[Math.floor(Math.random() * ahead.length)].grp.position.x;
    }
    const w = st.wpp(row.L.z), t = this.t;
    const side = this.peekSpot + tree.p.w * 0.3;                   // behind the fir's right side
    const cyc = (t % 4.2) / 4.2, out = this.found ? 1 : Math.max(0, Math.sin(Math.min(1, cyc / 0.55) * Math.PI)) ** 0.6;
    c.grp.visible = true;
    c.grp.position.x = side + (this.found ? 150 : 10 + 80 * out) * w;
    c.grp.position.y = row.pivot[1] + st.pathY(side) + (this.found ? Math.abs(Math.sin(t * 6)) * 8 * w : 0);
    c.grp.rotation.z = this.found ? 0.05 * Math.sin(t * 5) : -0.12 * out;
  }
  foundElf() {
    if (this.found) return;
    this.found = true;
    if (this.hooks.caption) this.hooks.caption(/penguin/.test(this.peek.L.name) ? 'You found the penguin!' : 'You found the elf!');
    if (this.hooks.sfx) { this.hooks.sfx.play('sparkle'); setTimeout(() => this.hooks.sfx && this.hooks.sfx.play('giggle', 1.5), 250); }
  }

  // the mitten: dropped on the town's platform once the children are aboard; hung up on the North
  // Pole's lamp post when the train gets in (someone found it)
  mittens() {
    const sim = this.sim, mt = this.st.nodes.get('G_mitten_town'), mp = this.st.nodes.get('G_mitten_pole');
    if (mt) mt.group.visible = sim.state !== 'title' && (sim.state !== 'wait' || sim.t > 4.5);
    if (mp) mp.group.visible = (sim.state === 'arrived' && sim.t > 4) || sim.state === 'fade' || sim.state === 'goodnight';
  }
  foundMitten(name) {
    if (this.saidMitten === name) return;
    this.saidMitten = name;
    if (this.hooks.caption) this.hooks.caption(/pole/.test(name) ? 'You found the lost mitten!' : 'Somebody dropped a mitten!');
  }

  // a whistle startles the animals close by: the owl flies off over the trees, the rabbit bolts. The
  // train whistles as it comes up on them, so it happens without a tap; a tap's toot does it too.
  startle() {
    const cam = this.hooks.camera, sim = this.sim, w0 = this.st.wpp(-200);
    if (!cam) return;
    for (const s of this.startles) {
      const n = s.n, x = n.group.getWorldPosition(new THREE.Vector3()).x;
      const near = Math.abs(x - cam.position.x) < 1400 * w0;
      if (!s.done && s.t0 == null && sim.state === 'run' && !s.cue && this.rAt(x) - sim.r < 180 && this.rAt(x) - sim.r > 60) { s.cue = true; this.snd.whistle(false); }
      if (!s.done && s.t0 == null && near && this.whistled != null && this.t - this.whistled < 0.6) s.t0 = this.t + (s.how === 'fly' ? 0.25 : 0.1);
      if (s.t0 == null || this.t < s.t0) continue;
      const u = Math.min(1, (this.t - s.t0) / (s.how === 'fly' ? 2.6 : 1.7)), w = this.st.wpp(n.L.z);
      if (!s.said) { s.said = true; if (this.hooks.sfx) this.hooks.sfx.play({ fly: 'hoot', hop: 'squeak', blow: 'pff' }[s.how]); }
      const m = s.alt || n;
      if (s.alt) { n.group.visible = false; s.alt.group.visible = true; }
      if (s.how === 'fly') {                     // wings out, up and away over the trees, beating
        m.group.position.set(m.base.x - 700 * u ** 1.4 * w, m.base.y + 620 * u * w, m.base.z);
        m.group.scale.set(1, 1 - 0.35 * Math.abs(Math.sin(u * 30)), 1);
        m.group.rotation.z = 0.2 * u;
      } else if (s.how === 'blow') {             // the snowman's hat: lifted off, tumbling away on the wind
        m.group.position.set(m.base.x + 1000 * u ** 1.3 * w, m.base.y + (380 * u + 60 * Math.sin(u * Math.PI)) * w, m.base.z);
        m.group.rotation.z = -7 * u;
      } else {                                   // three big hops off to the right
        m.group.position.set(m.base.x + 620 * u * w, m.base.y + Math.abs(Math.sin(u * 3 * Math.PI)) * 70 * w, m.base.z);
      }
      if (u >= 1) { s.done = true; s.t0 = null; m.group.visible = false; }
    }
  }
}
