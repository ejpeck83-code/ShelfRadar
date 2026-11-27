// Tap anything: every piece on the stage answers a tap. The people hop and wave, the animals call,
// the trees shake their snow off, gifts jump and jingle, the stars turn over and chime (each one the
// next note up, so tapping plays a tune), the sky sparkles, the mountains echo, the snow puffs.
//   Picking: a ray from the tap through the pieces' cards, tested against each artwork's own alpha
//   (so the clear corners of a card don't count), the top-most drawn piece wins; a big finger gets
//   some slack: if the tap lands on scenery right beside a character, the character takes it.
//   Pokes: a short offset on the piece's group (a hop, a wobble about its foot, a turn, a squash),
//   laid over whatever the ride did this frame and taken off again before the next one.
import * as THREE from 'three';

const KINDS = [
  [/^N69_/, 'elf'], [/^c_crew_/, 'penguin'], [/^F27_owl_fly/, 'owl'], [/^G_mitten|^G_hat/, 'gift'],                                        // (the hidden elf: found!)
  [/^N68_/, 'sleigh'],                                     // (Santa flying over the tundra)
  [/^c_\w+_(mug|cup)$|^p_child_\w+_mug$/, 'mug'], [/^c_pot$/, 'pot'], [/^c_sit_/, 'child'], [/^c_conductor/, 'penguin'], [/^c_(lady|gentleman|grandma)_/, 'grownup'],
  [/^coach_inside$/, 'lamp'], [/^coach_seats$/, 'snow'],
  [/^N67_toy_/, 'toy'], [/^N66_santa/, 'santa'], [/^N66_sack/, 'sleigh'],
  [/^N65_caribou/, 'team'], [/^N65_lantern/, 'lamp'], [/^N65_/, 'sleigh'],
  [/^(loco|coach)_/, 'train'],
  [/^p_conductor/, 'conductor'], [/^p_child/, 'child'], [/^p_elf/, 'elf'], [/^p_(lady|gentleman|grandma)/, 'grownup'],
  [/owl/, 'owl'], [/seal/, 'seal'], [/bear/, 'bear'], [/deer|caribou/, 'deer'], [/fox/, 'fox'], [/rabbit/, 'rabbit'],
  [/squirrel/, 'squirrel'], [/skater/, 'skater'], [/snowman/, 'snowman'], [/gift/, 'gift'],
  [/giant_tree/, 'bigtree'], [/L02b?_stars_/, 'star'], [/ribbon/, 'ribbon'], [/aurora|sky|star_field/, 'sky'],
  [/flag_rock/, 'solid'], [/flag/, 'flag'], [/clock/, 'clock'], [/lamp/, 'lamp'], [/sign/, 'sign'], [/N63_pole/, 'pole'],
  [/house|station|workshop|shed|igloo|village/, 'building'],
  [/tree|fir|pine|birch|spruce|little|cattails/, 'tree'],
  [/rock|stump|log|inukshuk|fence|bench|buffer|postbox|trolley|dock|platform/, 'solid'],
  [/creek/, 'water'], [/gorge|mountain|range|peak|hills|P40|P41/, 'mountain'], [/ice/, 'ice'],
  [/track|trestle|stilt/, 'track'],
  [/snow|ground|apron|drift|heap|cover|felt/, 'snow'],
];
const kindOf = (name) => (KINDS.find(([re]) => re.test(name)) || [null, 'other'])[1];

// what each kind does: m = motion (hop n times h frame px high, wobble a rad c times, spin, squash,
// flutter) over D seconds; snd = its sound; wave = the arms wave too; spark / poof / snowFall / glow
const DO = {
  penguin: { m: 'hop', n: 2, h: 16, D: 0.6, snd: 'squeak', wave: true },
  mug: { m: 'wobble', a: 0.1, c: 2, D: 0.6, snd: 'plip', marsh: true },
  pot: { m: 'wobble', a: 0.14, c: 1.5, D: 0.8, snd: 'pour' },
  sleigh: { m: 'wobble', a: 0.04, c: 2, D: 0.8, snd: 'jingle', spark: true },
  team: { m: 'hop', n: 1, h: 22, D: 0.6, snd: 'jingle' },
  santa: { m: 'hop', n: 1, h: 24, D: 0.6, snd: 'ding', wave: true, spark: true },
  toy: { m: 'hop', n: 2, h: 30, D: 0.8, snd: 'boing', spark: true },
  train: { m: 'hop', n: 1, h: 14, D: 0.45, snd: 'toot', puff: true },
  conductor: { m: 'hop', n: 1, h: 22, D: 0.6, snd: 'ding', wave: true },
  child: { m: 'hop', n: 2, h: 42, D: 0.9, snd: ['giggle', 1.5], wave: true },
  elf: { m: 'hop', n: 2, h: 46, D: 0.9, snd: ['giggle', 1.8], wave: true },
  grownup: { m: 'hop', n: 1, h: 32, D: 0.6, snd: ['giggle', 0.95], wave: true },
  owl: { m: 'hop', n: 1, h: 24, D: 0.7, snd: 'hoot' },
  seal: { m: 'hop', n: 2, h: 18, D: 0.7, snd: 'bark' },
  bear: { m: 'wobble', a: 0.06, c: 1.5, D: 1.0, snd: 'growl' },
  deer: { m: 'hop', n: 1, h: 36, D: 0.6, snd: 'snort' },
  fox: { m: 'hop', n: 1, h: 36, D: 0.6, snd: 'yip' },
  rabbit: { m: 'hop', n: 2, h: 54, D: 0.8, snd: 'squeak' },
  squirrel: { m: 'hop', n: 3, h: 26, D: 0.8, snd: 'chitter' },
  skater: { m: 'spin', D: 0.8, snd: 'sparkle', spark: true },
  snowman: { m: 'wobble', a: 0.12, c: 2.5, D: 1.2, snd: 'boing' },
  gift: { m: 'hop', n: 1, h: 64, D: 0.6, snd: 'jingle', spark: true },
  bigtree: { m: 'wobble', a: 0.012, c: 4, D: 1.2, snd: 'carol', snowFall: 22, glow: true, spark: true },
  tree: { m: 'wobble', a: 0.035, c: 4, D: 0.9, snd: 'rustle', snowFall: 10 },
  star: { m: 'spin', D: 0.9, snd: 'chime', spark: true },
  ribbon: { m: 'spin', D: 1.2, snd: 'chime', spark: true },
  sky: { snd: 'sparkle', spark: true },
  flag: { m: 'flutter', D: 0.8, snd: 'flap' },
  clock: { m: 'wobble', a: 0.04, c: 2, D: 0.8, snd: 'ticktock' },
  lamp: { m: 'wobble', a: 0.03, c: 2, D: 0.8, snd: 'tink', glow: true },
  sign: { m: 'wobble', a: 0.08, c: 3, D: 1.1, snd: 'boing' },
  pole: { m: 'wobble', a: 0.03, c: 2, D: 0.9, snd: 'chime', spark: true },
  building: { m: 'squash', D: 0.6, snd: 'knock', glow: true },
  solid: { m: 'wobble', a: 0.035, c: 2, D: 0.6, snd: 'thud' },
  water: { snd: 'plip', spark: true },
  ice: { snd: 'tink', spark: true },
  track: { snd: 'clack' },
  mountain: { snd: 'echo' },
  snow: { snd: 'pff', poof: true },
  other: { m: 'wobble', a: 0.03, c: 2, D: 0.6, snd: 'pop' },
};
const CHARACTER = new Set(['penguin', 'mug', 'pot', 'sleigh', 'team', 'santa', 'toy', 'train', 'conductor', 'child', 'elf', 'grownup', 'owl', 'seal', 'bear', 'deer', 'fox', 'rabbit', 'squirrel', 'skater', 'snowman', 'gift', 'star', 'ribbon', 'sign', 'lamp', 'clock', 'flag']);
const SPARK_COLORS = [[1, 0.86, 0.5], [1, 0.95, 0.75], [0.75, 0.9, 1], [1, 0.7, 0.6]];
const SLACK_PX = 28;                      // a big finger: how far round the tap a character still counts

const smooth = (u) => u * u * (3 - 2 * u);

// the motion at u (0..1): a hop, a wobble about the foot, a card turned over, a squash, a flutter
function motion(d, u) {
  const o = { dy: 0, rz: 0, sx: 1, sy: 1 }, fade = 1 - u;
  if (d.m === 'hop') {
    const s = Math.abs(Math.sin(Math.PI * d.n * u));
    o.dy = d.h * s * (1 - 0.35 * u);
    o.sy = 1 + 0.07 * (s - 0.5) * fade; o.sx = 2 - o.sy;
    o.rz = 0.03 * Math.sin(Math.PI * d.n * u) * fade;
  } else if (d.m === 'wobble') {
    o.rz = d.a * Math.sin(2 * Math.PI * d.c * u) * fade * fade;
  } else if (d.m === 'spin') {
    const c = Math.cos(2 * Math.PI * smooth(u));
    o.sx = Math.abs(c) < 0.03 ? 0.03 * Math.sign(c || 1) : c;
  } else if (d.m === 'squash') {
    const s = Math.sin(2 * Math.PI * 2 * u) * fade;
    o.sy = 1 - 0.045 * s; o.sx = 1 + 0.025 * s;
  } else if (d.m === 'flutter') {
    o.sx = 1 + 0.14 * Math.sin(2 * Math.PI * 5 * u) * fade;
    o.rz = 0.03 * Math.sin(2 * Math.PI * 2 * u) * fade;
  }
  return o;
}

export class Pokes {
  constructor(stage, ride, sfx, camera, opts = {}) {
    this.st = stage; this.ride = ride; this.sfx = sfx; this.camera = camera; this.reduced = !!opts.reducedMotion;
    this.ray = new THREE.Raycaster();
    this.active = new Map();              // target group -> poke
    this.alpha = new Map();               // texture -> { w, h, a } (a small copy of its alpha)
    this.picks = [];
    stage.root.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && m.userData.pick) this.picks.push(m); });
    // the little bits thrown out by a tap: glitter stars and cotton snow
    const mk = (tex) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 })); m.visible = false; stage.root.add(m); return m; };
    const meta = stage.data.meta, star = stage.tex[meta.fx.star], puffs = meta.puffs.map((n) => stage.tex[n]);
    this.sparks = Array.from({ length: 40 }, () => ({ m: mk(star), alive: false }));
    this.bits = Array.from({ length: 48 }, (_, i) => ({ m: mk(puffs[i % puffs.length]), alive: false }));
    this.t = 0;
  }

  // ---- picking ----
  shown(m) {
    if (m.material && m.material.visible === false) return false;   // (its art hasn't come in yet)
    for (let o = m; o; o = o.parent) if (!o.visible) return false;
    return true;
  }

  // is the artwork solid at this uv (or within a pixel or two of it)?
  solid(mesh, uv) {
    const tex = mesh.material.map || (mesh.material.uniforms && mesh.material.uniforms.map.value);
    const img = tex && tex.image;
    if (!img || !uv) return true;
    let A = this.alpha.get(tex);
    if (!A) {
      const s = Math.min(1, 160 / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
      try {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
        const d = g.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3];
        A = { w, h, a };
      } catch (e) { A = { w: 0 }; }          // can't read it back: count the whole card
      this.alpha.set(tex, A);
    }
    if (!A.w) return true;
    const x = Math.round(uv.x * (A.w - 1)), y = Math.round((1 - uv.y) * (A.h - 1));
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < A.w && yy < A.h && A.a[yy * A.w + xx] > 60) return true;
    }
    return false;
  }

  // the top-most solid piece under one screen point
  hitAt(cx, cy, list) {
    const v = new THREE.Vector2((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
    this.ray.setFromCamera(v, this.camera);
    const hits = this.ray.intersectObjects(list, false).filter((h) => this.solid(h.object, h.uv));
    hits.sort((a, b) => b.object.renderOrder - a.object.renderOrder);
    return hits[0] || null;
  }

  // a tap at a screen point (CSS px): find what's there and poke it
  tap(cx, cy) {
    const list = this.picks.filter((m) => this.shown(m));
    let hit = this.hitAt(cx, cy, list), kind = hit ? kindOf(hit.object.userData.L.name) : null;
    if (!hit || !CHARACTER.has(kind)) {      // a near miss on a character beats the scenery behind it
      let best = null;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, h = this.hitAt(cx + Math.cos(a) * SLACK_PX, cy + Math.sin(a) * SLACK_PX, list);
        if (h && CHARACTER.has(kindOf(h.object.userData.L.name)) && (!best || h.object.renderOrder > best.object.renderOrder)) best = h;
      }
      if (best) { hit = best; kind = kindOf(best.object.userData.L.name); }
    }
    if (!hit) {                              // the navy beyond the stage: a little sparkle in the air
      const v = new THREE.Vector3((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
      const p = this.camera.position.clone().addScaledVector(v, (-300 - this.camera.position.z) / v.z);
      this.burst(p, 8, 1e6);
      this.sfx.play('chime');
      return 'air';
    }
    if (/^N69_/.test(hit.object.userData.L.name) && this.ride.foundElf) this.ride.foundElf();
    if (/^G_mitten/.test(hit.object.userData.L.name) && this.ride.foundMitten) this.ride.foundMitten(hit.object.userData.L.name);
    this.poke(hit, kind);
    return kind;
  }

  // ---- the pokes ----
  poke(hit, kind) {
    const d = DO[kind] || DO.other, mesh = hit.object, L = mesh.userData.L, st = this.st;
    const z = hit.point.z, w = st.wpp(z), order = mesh.renderOrder + 0.5;
    // the sound
    if (Array.isArray(d.snd)) this.sfx.play(d.snd[0], d.snd[1]); else if (d.snd) this.sfx.play(d.snd);
    // the bits: a few glitter stars always (you can see where you tapped), more for the sparkly things
    this.burst(hit.point, d.spark ? 16 : 8, order);
    if (d.poof) this.poof(hit.point, 12, order);
    if (d.puff) { this.ride.spawnPuff('chuff', 1); this.ride.spawnPuff('chuff', 0.8); }
    if (d.marsh && this.ride.cocoa) { this.ride.cocoa.marshmallow(st.nodes.get(L.name)); this.sfx.play('giggle', 1.3); }
    // the piece itself
    if (!d.m) return;
    let target, anchor = new THREE.Vector2(), nd = null;
    if (L.car) target = st.car(L.car).group;
    else if (L.row) {
      target = mesh.parent.parent;
      const card = mesh.parent, h = mesh.geometry.parameters.height;
      anchor.set(card.position.x, card.position.y - h / 2);
    } else {
      nd = st.nodes.get(L.name);
      if (kind !== 'mug') while (nd && nd.L.parent) nd = st.nodes.get(nd.L.parent);   // an arm: the whole puppet
      if (!nd) return;
      target = nd.group;
      anchor.set(nd.card.position.x, nd.card.position.y - nd.p.h / 2);
    }
    const wide = !!L.row && mesh.geometry.parameters.width / w > 700;   // a strip of scenery: no tipping it over
    const p = { target, anchor, d: wide && d.m === 'wobble' ? { ...d, m: 'squash' } : d, age: 0, w: st.wpp(target.getWorldPosition(new THREE.Vector3()).z), extra: [] };
    if (d.wave && nd) for (const a of st.nodes.values()) if (a.L.parent === nd.L.name && (a.L.arm || (a.L.santa && a.L.santa.arm))) p.extra.push({ g: a.group, ph: a.L.arm && a.L.arm.side === 'L' ? 0 : 1.3 });
    if (d.glow && nd) p.glows = [...st.nodes.values()].filter((g) => g.L.add && g.L.name.startsWith(nd.L.name + '_') && g.mat).map((g) => g.mat);
    if (d.snowFall) this.snowFall(mesh, hit.point, d.snowFall, order, wide);
    if (this.reduced && (d.m === 'spin' || d.m === 'hop')) p.d = { ...p.d, h: (p.d.h || 0) * 0.5 };
    this.active.set(target, p);              // a second tap on the same piece starts it again
  }

  // take this frame's offsets off (before the ride moves things for the next frame)
  undo() {
    for (const p of this.active.values()) {
      if (!p.snap) continue;
      const s = p.snap;
      p.target.position.copy(s.pos); p.target.rotation.z = s.rz; p.target.scale.copy(s.scale);
      for (const e of p.extra) e.g.rotation.z = e.rz0;
      if (p.glows) p.glows.forEach((m, i) => { m.opacity = s.op[i]; });
      p.snap = null;
    }
  }

  // lay the offsets over what the ride did this frame; move the bits
  apply(dt) {
    this.t += dt;
    const R = new THREE.Vector2();
    for (const [g, p] of this.active) {
      p.age += dt;
      const u = p.age / p.d.D;
      if (u >= 1) { this.active.delete(g); continue; }
      const o = motion(p.d, u), T = p.target;
      p.snap = { pos: T.position.clone(), rz: T.rotation.z, scale: T.scale.clone(), op: p.glows ? p.glows.map((m) => m.opacity) : null };
      // keep the anchor (the piece's foot) where it was: scale and turn about it, then lift
      const a = p.anchor, s0 = T.scale;
      const ax = a.x * s0.x, ay = a.y * s0.y;
      R.set(ax * o.sx, ay * o.sy).rotateAround(new THREE.Vector2(), o.rz);
      const lx = ax - R.x, ly = ay - R.y, c = Math.cos(T.rotation.z), sn = Math.sin(T.rotation.z);
      T.position.x += lx * c - ly * sn;
      T.position.y += lx * sn + ly * c + o.dy * p.w;
      T.rotation.z += o.rz; T.scale.x *= o.sx; T.scale.y *= o.sy;
      for (const e of p.extra) { e.rz0 = e.g.rotation.z; e.g.rotation.z += 0.55 * Math.sin(2 * Math.PI * 3 * u + e.ph) * (1 - u); }
      if (p.glows) for (const m of p.glows) m.opacity *= 1 + 1.4 * (1 - u);
    }
    for (const b of [...this.sparks, ...this.bits]) {
      if (!b.alive) continue;
      b.age += dt;
      if (b.age < 0) continue;              // (snow off a shaken tree comes down a little at a time)
      b.m.visible = true;
      const u = b.age / b.life;
      if (u >= 1) { b.alive = false; b.m.visible = false; continue; }
      b.vx *= Math.exp(-dt * b.drag); b.vy = b.vy * Math.exp(-dt * b.drag) - b.g * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      const s = b.s * (b.shrink ? 1 - 0.6 * u : 1);
      b.m.position.set(b.x + (b.sway ? Math.sin(this.t * 2.2 + b.ph) * b.sway : 0), b.y, b.z);
      b.m.scale.set(s, s * (b.asp || 1), 1); b.m.rotation.z += b.spin * dt;
      b.m.material.opacity = Math.min(1, b.age / 0.06) * (u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1) * (b.op || 1);
    }
  }

  // glitter stars thrown out from a point
  // (sizes are frame px at the hit's depth, scaled by how close the camera is: up close for the cocoa a
  //  burst would fill the screen)
  near(at) { return Math.min(1, Math.max(0.25, this.camera.position.distanceTo(at) / (800 - at.z))); }

  burst(at, n, order) {
    const w = this.st.wpp(at.z) * this.near(at);
    for (let i = 0; i < n; i++) {
      const b = this.sparks.find((q) => !q.alive);
      if (!b) return;
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, sp = (190 + Math.random() * 200) * w;
      const col = SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)];
      Object.assign(b, { alive: true, age: 0, life: 0.55 + Math.random() * 0.3, x: at.x, y: at.y, z: at.z + 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 40 * w, g: 260 * w, drag: 3, spin: (Math.random() - 0.5) * 9, s: (26 + Math.random() * 20) * w, shrink: true, sway: 0, op: 1 });
      b.m.material.color.setRGB(col[0], col[1], col[2]); b.m.visible = true; b.m.renderOrder = order; b.m.position.set(at.x, at.y, at.z);
    }
  }

  // cotton snow puffed up from a point (a tap on the snow)
  poof(at, n, order) {
    const w = this.st.wpp(at.z) * this.near(at);
    for (let i = 0; i < n; i++) {
      const b = this.bits.find((q) => !q.alive);
      if (!b) return;
      const a = Math.PI * (0.15 + 0.7 * Math.random()), sp = (120 + Math.random() * 140) * w;
      const tx = b.m.material.map.image;
      Object.assign(b, { alive: true, age: 0, life: 0.9 + Math.random() * 0.5, x: at.x, y: at.y, z: at.z + 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 380 * w, drag: 2.2, spin: (Math.random() - 0.5) * 4, s: (12 + Math.random() * 12) * w, asp: tx.height / tx.width, shrink: false, sway: 0, op: 0.95 });
      b.m.material.color.setRGB(0.86, 0.9, 1); b.m.visible = true; b.m.renderOrder = order;
    }
  }

  // a shaken tree: snow slides off its branches and drifts down
  snowFall(mesh, at, n, order, wide) {
    const box = new THREE.Box3().setFromObject(mesh), z = at.z, w = this.st.wpp(z);
    const x0 = wide ? at.x - 140 * w : box.min.x + (box.max.x - box.min.x) * 0.15, x1 = wide ? at.x + 140 * w : box.max.x - (box.max.x - box.min.x) * 0.15;
    const y0 = wide ? at.y : box.min.y + (box.max.y - box.min.y) * 0.45, y1 = wide ? at.y + 80 * w : box.max.y - (box.max.y - box.min.y) * 0.05;
    for (let i = 0; i < n; i++) {
      const b = this.bits.find((q) => !q.alive);
      if (!b) return;
      const tx = b.m.material.map.image;
      Object.assign(b, { alive: true, age: -Math.random() * 0.35, life: 1.4 + Math.random() * 0.8, x: x0 + Math.random() * (x1 - x0), y: y0 + Math.random() * (y1 - y0), z: z + 1, vx: (Math.random() - 0.5) * 30 * w, vy: 10 * w, g: 160 * w, drag: 1.2, spin: (Math.random() - 0.5) * 3, s: (8 + Math.random() * 10) * w, asp: tx.height / tx.width, shrink: false, sway: 6 * w, ph: Math.random() * 6, op: 0.95 });
      b.m.material.color.setRGB(0.86, 0.9, 1); b.m.visible = false; b.m.renderOrder = order;
    }
  }

  // drop everything (the curtain, a jump along the line)
  clear() {
    this.undo();
    this.active.clear();
    for (const b of [...this.sparks, ...this.bits]) { b.alive = false; b.m.visible = false; }
  }
}
