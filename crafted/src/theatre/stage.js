// The papercraft theatre's stage. Every piece of artwork (theatre/scene.json) is its own card at its
// own depth. Pieces are authored on a 1920x1080 frame; each is placed by casting its frame position
// out from the hero camera (a little above and to the left) onto its depth, so the hero view keeps
// the approved composition while the cards really stand apart.
//   cards: the artwork under a raking key light (relief from the artwork itself: felt fibres,
//          corrugation, glitter, brush strokes), a stack of darkened copies behind for its thickness
//   folds: the few real 3D surfaces (the platform deck, the station's side wall and roof end)
//   haze:  far planes sink a little into the night air
// The ride is one long stage. A piece belongs to one of:
//   a set:  a scene at one point of the line (the town's station, the North Pole), moved there whole
//   a car:  the loco or the coach, which run along the line and lean on its slopes
//   a row:  repeated along the line (ground, track, drifts, far snow, trees), its copies cut to follow
//           the line's rise and fall; or hung from the theatre's fly (sky, stars: they stay in the
//           frame) or slowly scrolling (the mountains)
// Pieces can turn about a pivot, hang off another piece (parent), and stand on their set's deck.
import * as THREE from 'three';

export const FRAME_W = 1920, FRAME_H = 1080, FOV = 30, CAMZ = 800;
export const HERO_POS = new THREE.Vector3(-160, 100, CAMZ);
export const HERO_AIM = new THREE.Vector3(0, 0, -200);
// the ground line the set pieces were laid out on (frame y at depth z: theatre/pipeline ground()), and the
// depths the stage floor covers (src/theatre/floor.js)
export const GROUND = (z) => 540 + (363 * 910) / (800 - z);
export const GROUND_Z = [-470, -128];

const KEY = new THREE.Vector3(-0.55, 0.62, 0.56).normalize();
const HAZE = new THREE.Color().setRGB(0.15, 0.2, 0.36, THREE.SRGBColorSpace);
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = `
uniform sampler2D map; uniform vec3 tint; uniform float opacity, relief, haze, shadeMul, edge, soft; uniform vec3 hazeColor, lightDir; uniform vec2 texel;
varying vec2 vUv;
float hc;
// the height the relief is read from: the art's brightness; at the cut edge it falls away with the
// alpha (edge 1: the edge is embossed too) or not (edge 0: pieces seen close up, where the emboss of
// the soft cut edge reads as a second outline)
float ht(vec2 uv){ vec4 c = texture2D(map, uv); float l = dot(c.rgb, vec3(0.299, 0.587, 0.114)); return mix(mix(hc, l, c.a), l * c.a, edge); }
void main(){
  vec2 dx = dFdx(vUv), dy = dFdy(vUv);
  dx *= 1.6 * max(1.0, texel.x / max(length(dx), 1e-7));
  dy *= 1.6 * max(1.0, texel.y / max(length(dy), 1e-7));
  vec4 c = texture2D(map, vUv, soft);      // (soft: out of focus, a miniature's shallow depth of field)
  hc = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  float gx = ht(vUv + dx) - ht(vUv - dx);
  float gy = ht(vUv + dy) - ht(vUv - dy);
  if (c.a * opacity < 0.004) discard;
  vec3 n = normalize(vec3(-gx * relief * 3.4, -gy * relief * 3.4, 1.0));
  float s = clamp(dot(n, lightDir) / lightDir.z, 0.66, 1.34);
  vec3 col = c.rgb * tint * s * shadeMul;
  col = mix(col, hazeColor, haze);
  gl_FragColor = linearToOutputTexel(vec4(col, c.a * opacity));
}`;

// a miniature's shallow depth of field: the train's plane sharp, the far backdrop and the pieces close
// to the lens a little soft (a mip bias: free to draw). The sky and what hangs from the fly stay crisp,
// and so does the giant tree the finale is built round.
function softOf(L) {
  if (L.zoom || /sky|star|moon|ribbon|giant_tree/.test(L.name)) return 0;
  if (L.z < -290) return Math.min(1, (-L.z - 290) / 380) * 1.4;
  if (L.z > 60) return Math.min(1, (L.z - 60) / 60) * 1.8;
  return 0;
}

export const lin = (t) => new THREE.Color().setRGB(t[0], t[1], t[2], THREE.SRGBColorSpace);

// how each kind of piece is made: relief strength and card thickness (world units); a piece can say
function look(L) {
  const n = L.name;
  let relief = 0.45, thick = 0;
  if (/sky/.test(n)) relief = 0.2;
  else if (/star/.test(n)) { relief = 0.75; thick = 2.5; }
  else if (/mountains|village|L05_trees|snow_far|snow_mid|D04_house/.test(n)) { relief = 0.45; thick = 5; }
  else if (/L06_station|D06_station/.test(n)) { relief = 0.5; thick = 4; }
  else if (/L08q_|D08q_/.test(n)) { relief = 0.5; thick = 4.5; }
  else if (/felt_ground/.test(n)) relief = 0.45;
  else if (/snow_/.test(n)) { relief = 0.5; thick = 7; }
  else if (/fence|bench|postbox/.test(n)) { relief = 0.55; thick = 6; }
  else if (/F2[0-9]_|C3[0-9]_|P4[0-9]_|N6|T5|K4/.test(n) && !/shadow|glow|halo|treeline|creek/.test(n)) { relief = 0.5; thick = 4; }
  else if (/treeline/.test(n)) { relief = 0.45; thick = 5; }
  else if (/fg_tree/.test(n)) { relief = 0.6; thick = 10; }
  else if (/platform|track|deck|side|roofside/.test(n)) relief = 0.55;
  if (L.relief != null) relief = L.relief;
  if (L.thick != null) thick = L.thick;
  const haze = /sky|star/.test(n) ? 0 : Math.max(0, Math.min(0.24, (-L.z - 260) / 1700));
  return { relief, thick, haze };
}

const SEGS = 28;                          // a row copy's columns: enough to follow the line's bends
const SEGS_TWIST = 96;                    // ... and to turn the track over in the corkscrew

export class Stage {
  constructor(data, images) {
    this.data = data;
    this.images = images;
    this.root = new THREE.Group();
    this.hero = new THREE.PerspectiveCamera(FOV, FRAME_W / FRAME_H, 1, 6000);
    this.hero.position.copy(HERO_POS);
    this.hero.lookAt(HERO_AIM);
    this.hero.updateMatrixWorld(true);
    this.nodes = new Map();
    this.items = [];                      // [sortKey, mesh]: draw order (nothing writes depth: cards are drawn back to front)
    this.sets = new Map();                // name -> { group, decks }
    this.cars = new Map();                // name -> { group, origin }
    this.rows = [];                       // repeated pieces (see placeRows)
    this.pathY = () => 0;                 // the line's height at a world x (relative to the North Pole); the ride sets it
    this._v = new THREE.Vector3();
  }

  // a frame pixel at depth z -> world x, y (cast from the hero camera)
  world(px, py, z) {
    const v = this._v.set((px / FRAME_W) * 2 - 1, 1 - (py / FRAME_H) * 2, 0.5).unproject(this.hero).sub(this.hero.position).normalize();
    const t = (z - this.hero.position.z) / v.z;
    return [this.hero.position.x + v.x * t, this.hero.position.y + v.y * t];
  }

  place(rect, z) {
    const mx = (rect[0] + rect[2]) / 2, my = (rect[1] + rect[3]) / 2;
    const x0 = this.world(rect[0], my, z)[0], x1 = this.world(rect[2], my, z)[0];
    const y0 = this.world(mx, rect[1], z)[1], y1 = this.world(mx, rect[3], z)[1];
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y0 - y1 };
  }

  wpp(z) { return this.world(1001, 540, z)[0] - this.world(1000, 540, z)[0]; }   // world units per frame px

  // the art: what has come (the early art: the show can start) is loaded now; the rest gets a placeholder
  // texture whose materials stay hidden until its picture arrives (more(), when the late art script runs)
  async load() {
    const loader = new THREE.TextureLoader();
    const names = new Set(this.data.pieces.map((p) => p.img));
    for (const p of this.data.meta.puffs) names.add(p);
    for (const p of Object.values(this.data.meta.fx || {}).flat()) names.add(p);
    this.tex = {}; this.pending = new Set();
    await Promise.all([...names].map((n) => new Promise((res, rej) => {
      if (!this.images[n]) {
        const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
        t.userData.pending = true; t.userData.mats = []; t.userData.texel = new THREE.Vector2(1 / 1024, 1 / 1024);
        this.tex[n] = t; this.pending.add(n); res(); return;
      }
      loader.load(this.images[n], (t) => {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
        t.userData.texel = new THREE.Vector2(1 / t.image.width, 1 / t.image.height);
        this.tex[n] = t; res();
      }, undefined, () => rej(new Error('art ' + n)));
    })));
  }

  // the late art has come: fill in the placeholders (resolves when every picture is in)
  more() {
    const waits = [];
    for (const n of [...this.pending]) {
      if (!this.images[n]) continue;
      const t = this.tex[n], img = new Image();
      waits.push(new Promise((res) => {
        img.onload = () => {
          t.image = img; t.needsUpdate = true; t.userData.pending = false;
          t.userData.texel.set(1 / img.width, 1 / img.height);
          for (const m of t.userData.mats) m.visible = true;
          this.pending.delete(n); res();
        };
        img.onerror = () => { this.pending.delete(n); res(); };
      }));
      img.src = this.images[n];
    }
    return Promise.all(waits);
  }

  // a material on a texture still to come stays hidden till it comes
  track(m, tex) {
    if (tex && tex.userData.pending) { m.visible = false; tex.userData.mats.push(m); }
    return m;
  }

  material(tex, L, lk, shadeMul = 1) {
    return this.track(new THREE.ShaderMaterial({
      uniforms: {
        map: { value: tex }, tint: { value: lin(L.tint) }, opacity: { value: L.opacity ?? 1 },
        relief: { value: L.zoom ? Math.min(lk.relief, 0.12) : lk.relief },   // close up the photo carries its own texture; strong relief draws its bevels as lines
        haze: { value: lk.haze }, hazeColor: { value: HAZE }, lightDir: { value: KEY }, shadeMul: { value: shadeMul },
        edge: { value: L.zoom ? 0 : 1 }, soft: { value: softOf(L) },   // (and a close-up piece gets a gentler relief: see material())
        texel: { value: (tex && tex.userData.texel) || new THREE.Vector2(1 / ((tex && tex.image && tex.image.width) || 1024), 1 / ((tex && tex.image && tex.image.height) || 1024)) },
      },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }), tex);
  }

  basic(tex, L) {
    return this.track(new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, color: lin(L.tint), opacity: L.opacity ?? 1,
      blending: L.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    }), tex);
  }

  // texture residency: each texture belongs to the sets and rows that use it ('*' = always needed); the
  // ride frees the ones whose owners are all far off and uploads the ones coming up (keeps a phone's
  // GPU memory to the stretch of line around the camera)
  own(tex, L) {
    if (!tex) return;
    const o = (this.owners ||= new Map());
    if (!o.has(tex)) o.set(tex, new Set());
    const inside = L.cocoa && !['side', 'back', 'kidmug'].includes(L.cocoa.role);   // the coach's inside: only round the cocoa
    o.get(tex).add(L.set ? 'set:' + L.set : inside ? 'cocoa' : L.row && (L.row.from != null || L.row.to != null) ? 'row:' + (L.row.id || L.name) : '*');
  }

  residency(active, renderer) {
    let freed = 0, loaded = 0;
    for (const [tex, owners] of this.owners || []) {
      const need = owners.has('*') || [...owners].some((k) => active.has(k));
      if (need && !tex.userData.resident) { renderer.initTexture(tex); tex.userData.resident = true; loaded++; }
      else if (!need && tex.userData.resident) { tex.dispose(); tex.userData.resident = false; freed++; }
    }
    return { freed, loaded };
  }

  add(key, mesh) { mesh.userData.key = key; this.items.push([key, mesh]); return mesh; }

  set(name) {
    let s = this.sets.get(name);
    if (!s) { s = { group: new THREE.Group(), decks: [] }; s.group.name = 'set:' + name; this.root.add(s.group); this.sets.set(name, s); }
    return s;
  }

  car(name) {
    let c = this.cars.get(name);
    if (!c) {
      const A = this.data.meta.train.cars[name];
      const [x, y] = this.world(A.at[0], A.at[1], A.z);
      c = { group: new THREE.Group(), origin: new THREE.Vector3(x, y, 0) };
      c.group.name = 'car:' + name; c.group.position.copy(c.origin);
      this.root.add(c.group); this.cars.set(name, c);
    }
    return c;
  }

  // the deck a standing piece stands on: its own set's
  deckY(set) {
    const s = this.sets.get(set);
    const d = (s && s.decks[0]) || this.deckL;
    // (its height where the people stand, xa: the hero camera is turned a little, so a level line on the
    //  frame isn't level in the world, and measured at its far end (x0) the deck came out 30 units high
    //  at the station: the station's wall showed under the planks)
    return this.world(d.xa ?? (d.x0 + d.x1) / 2, d.y, d.zf)[1];
  }

  // the stage floor's height at depth z (src/theatre/floor.js lays it out level from the same line)
  groundY(z) { return this.world(960, GROUND(z), z)[1]; }

  // How far each piece moves up or down to stand on its floor (world units; 0 for most). The hero camera
  // is turned a little, so a level line on the frame slopes in the world: a piece laid out on the ground
  // line on the left of the frame came out above the floor, one on the right sank into it (the floor
  // cut off the caribou's hooves). Two kinds stand:
  //   stand: on its set's deck, the bottom of its artwork (foot: the clear margin under it) on the planks
  //   on the ground: an unparented set piece laid out on the ground line (within 45 frame px of it) at a
  //     depth the floor covers keeps its artwork's authored offset from that line, measured at the floor's
  //     own x (a straight move up or down, so the margin under its artwork doesn't come into it)
  // Its glow, halo and shadow (named after it) and anything placed on it (on: its name) move with it.
  heights(pieces) {
    const lift = new Map();
    this.grounded = new Set();            // the pieces on the stage floor (each gets a contact shadow: ground())
    for (const L of pieces) {
      if (!L.rect || L.parent || L.car || L.row || L.floor || L.fold || L.shadow || L.add || !L.set) continue;
      const p = this.place(L.rect, L.z), foot = (L.foot || 0) * p.h;
      const deck = this.sets.get(L.set) && this.sets.get(L.set).decks.find((d) => Math.abs(L.z - d.zf) <= 1);
      if (deck && Math.abs(L.rect[1] - deck.y) <= 12) {   // the platform's front: its top edge (level: it's a card) at the deck's lip
        lift.set(L.name, this.deckY(L.set) - (p.cy + p.h / 2));
        (this.faces ||= new Set()).add(L.name);
        continue;
      }
      if (L.stand) {
        const up = L.lift ? this.world(0, 540, L.z)[1] - this.world(0, 540 + L.lift, L.z)[1] : 0;
        lift.set(L.name, this.deckY(L.set) + up + p.h / 2 - p.cy - foot);
      } else if (L.z >= GROUND_Z[0] && L.z <= GROUND_Z[1] && Math.abs(L.rect[3] - GROUND(L.z)) <= 45) {
        const cx = (L.rect[0] + L.rect[2]) / 2, g = GROUND(L.z);
        lift.set(L.name, this.groundY(L.z) - this.world(cx, g, L.z)[1]);   // (a straight move: the artwork keeps its own bottom where it was drawn)
        this.grounded.add(L.name);
      }
    }
    // a part of a piece with its own feet on the ground line (the sleigh's runners, its team) moves with
    // the piece and then by the difference the turned camera makes at its own x (tight: within 12 px)
    const by = new Map(pieces.map((L) => [L.name, L]));
    const carried = (L) => { let d = 0; for (let q = by.get(L.parent); q; q = by.get(q.parent)) d += lift.get(q.name) || 0; return d; };
    for (const L of pieces) {
      if (!L.rect || !L.parent || L.car || L.row || L.shadow || L.add || !(L.z >= GROUND_Z[0] && L.z <= GROUND_Z[1])) continue;
      if (Math.abs(L.rect[3] - GROUND(L.z)) > 12) continue;
      const cx = (L.rect[0] + L.rect[2]) / 2, g = GROUND(L.z);
      lift.set(L.name, this.groundY(L.z) - this.world(cx, g, L.z)[1] - carried(L));
      this.grounded.add(L.name);
      for (let q = by.get(L.parent); q; q = by.get(q.parent)) this.grounded.delete(q.name);   // (the sleigh's body is up on its runners)
    }
    for (let round = 0; round < 2; round++) {   // (twice: the mitten follows the lamp, its shadow the mitten)
      const bases = [...lift.keys()].sort((a, b) => b.length - a.length);
      for (const L of pieces) {
        if (lift.has(L.name) || L.car || L.row) continue;
        const base = L.on || bases.find((b) => L.name.startsWith(b + '_'));
        if (!base || !lift.has(base)) continue;
        if ((by.get(base) || {}).parent === L.parent || (L.on && !L.parent)) lift.set(L.name, lift.get(base));   // (a part's shadow hangs off the same piece)
      }
    }
    return lift;
  }

  build() {
    const pieces = this.data.pieces;
    for (const L of pieces) if (L.floor) this.set(L.set).decks.push(L);
    this.deckL = pieces.find((p) => p.floor);
    this.lift = this.heights(pieces);
    const blob = document.createElement('canvas'); blob.width = blob.height = 128;
    const g = blob.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    this.blob = new THREE.CanvasTexture(blob);
    // each row's period comes from its master piece (its shadow repeats in step with it)
    // (a mirrored row's copies are trimmed inside their solid part: trim = [left, right] fractions)
    this.periods = {}; this.masters = {};
    for (const L of pieces) {
      if (!L.row || L.row.id !== L.name) continue;
      const p = this.place(L.rect, L.z), tr = L.row.trim || [0.006, 0.006];
      this.masters[L.name] = { p, tl: tr[0] * p.w, tr: tr[1] * p.w };
      this.periods[L.name] = L.row.mirror ? p.w * (1 - tr[0] - tr[1]) : p.w * (1 - (L.row.overlap ?? 0.1));
    }
    const done = new Set();
    let left = pieces.slice();
    while (left.length) {                 // parents before their children
      const next = [];
      for (const L of left) {
        if (L.parent && !done.has(L.parent)) next.push(L);
        else { this.piece(L); done.add(L.name); }
      }
      if (next.length === left.length) throw new Error('missing parent: ' + next[0].parent);
      left = next;
    }
  }

  // after the scene has added its own pieces (steam, snow, light pools): fix the draw order
  finalize() {
    this.items.sort((a, b) => a[0] - b[0]);
    this.items.forEach(([, m], i) => { m.renderOrder = i; });
    this.keys = this.items.map(([k]) => k);
  }

  // a piece that walks between depths (the caribou crossing the line) is drawn in its new place:
  // every mesh under the group takes the draw order its depth would have had
  reorder(group, dz) {
    const K = this.keys;
    if (!K) return;                       // not drawn yet: finalize() sets the order
    group.traverse((m) => {
      if (!m.isMesh || m.userData.key == null) return;
      const k = m.userData.key + dz;
      let lo = 0, hi = K.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (K[mid] < k) lo = mid + 1; else hi = mid; }
      m.renderOrder = lo - 0.5 + (m.userData.key % 1e-3);
    });
  }

  container(L) {
    if (L.car) return this.car(L.car).group;
    if (L.set) return this.set(L.set).group;
    return this.root;
  }

  // one card: the artwork and its cut edge, as a group (for a row: its geometry can be bent)
  card(L, w, h, segs = 1) {
    const tex = this.tex[L.img], lk = look(L);
    const geo = new THREE.PlaneGeometry(w, h, segs, 1);
    const mat = L.shadow || L.add ? this.basic(tex, L) : this.material(tex, L, lk);
    const card = new THREE.Group(), main = new THREE.Mesh(geo, mat);
    main.userData.L = L; main.userData.pick = !L.shadow && !L.add;    // a tap can find it (src/theatre/pokes.js)
    card.add(this.add(L.z, main));
    const thick = lk.thick * Math.max(0, 1 - softOf(L) / 1.6);   // (out of focus, a card's crisp cut edge would give it away)
    if (!L.shadow && !L.add && thick > 0.4) {             // the card's cut edge: darkened copies behind it, one draw
      const k = Math.max(3, Math.ceil(thick / 0.9));
      const em = this.track(new THREE.MeshBasicMaterial({ map: tex, color: lin(L.tint).multiplyScalar(0.4), transparent: true, depthWrite: false, alphaTest: 0.35 }), tex);
      const inst = new THREE.InstancedMesh(geo, em, k), m4 = new THREE.Matrix4();
      for (let i = 1; i <= k; i++) inst.setMatrixAt(i - 1, m4.makeTranslation(0, 0, (-thick * i) / k));
      inst.frustumCulled = false;                        // (its geometry may bend to the line after this)
      card.add(this.add(L.z - 1e-4, inst));
    }
    this.own(tex, L);
    return { card, geo, mat };
  }

  piece(L) {
    const tex = this.tex[L.img], lk = look(L);
    const parentObj = this.container(L);
    const origin = L.car ? this.car(L.car).origin : null;
    this.own(tex, L);
    if (L.floor) {                        // a horizontal surface from the front lip (zf) back to zb
      const [x0] = this.world(L.x0, L.y, L.zf), [x1] = this.world(L.x1, L.y, L.zf), y = this.world(L.xa ?? (L.x0 + L.x1) / 2, L.y, L.zf)[1];
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, L.zf - L.zb), this.material(tex, L, lk, 1.08));
      m.rotation.x = -Math.PI / 2;
      m.position.set((x0 + x1) / 2, y, (L.zf + L.zb) / 2);
      m.userData.deck = true;            // (src/theatre/blockout.js draws it as a floor)
      parentObj.add(this.add(L.z, m));
      return;
    }
    if (L.fold) {                         // a side surface going back from the front edge x
      const [x, y0] = this.world(L.x, L.y0, L.zf);
      const y1 = L.toDeck ? this.deckY(L.set) : this.world(L.x, L.y1, L.zf)[1];
      const m = new THREE.Mesh(new THREE.PlaneGeometry(L.zf - L.zb, y0 - y1), this.material(tex, L, lk, 0.92));
      m.rotation.y = -Math.PI / 2;
      m.position.set(x, (y0 + y1) / 2, (L.zf + L.zb) / 2);
      parentObj.add(this.add(L.z, m));
      return;
    }
    const p = this.place(L.rect, L.z);
    if (L.row) { this.rowPiece(L, p); return; }
    const { card, mat, geo } = this.card(L, p.w, p.h, L.bend ? 48 : 1);
    const pv = L.pivot ? this.world(L.pivot[0], L.pivot[1], L.z) : [p.cx, p.cy];
    card.position.set(p.cx - pv[0], p.cy - pv[1], 0);
    const grp = new THREE.Group();
    grp.add(card);
    grp.position.set(pv[0], pv[1], L.z);
    const authored = grp.position.clone();
    grp.position.y += this.lift.get(L.name) || 0;   // on its floor (see heights())
    if (L.stand) {                        // stand on the deck (lift: frame px above it, a stacked present)
      const dy = this.deckY(L.set);
      if (!L.lift) {                      // and its soft contact shadow
        const [sw, sx] = this.footprint(L, p);
        const cs = new THREE.Mesh(new THREE.PlaneGeometry(sw, 16), new THREE.MeshBasicMaterial({ map: this.blob, color: 0, transparent: true, opacity: 0.55, depthWrite: false }));
        cs.rotation.x = -Math.PI / 2;
        cs.userData.contact = true;
        cs.position.set(p.cx + sx + 2, dy + 0.2, L.z - 2);
        if (L.board != null) { cs.position.sub(grp.position); grp.add(cs); }   // a traveller takes it along
        else parentObj.add(cs);
        this.add(L.z - 0.5, cs);
      }
    }
    if (L.parent) {
      const P = this.nodes.get(L.parent);
      grp.position.copy(authored).sub(P.authored);
      grp.position.y += this.lift.get(L.name) || 0;
      P.group.add(grp);
    } else {
      if (origin) grp.position.sub(origin);
      parentObj.add(grp);
    }
    const node = { L, group: grp, card, mat, authored, base: grp.position.clone(), p };
    if (L.bend) node.bend = { geo, base: Float32Array.from(geo.attributes.position.array) };
    this.nodes.set(L.name, node);
    if (this.grounded.has(L.name)) this.ground(node);
  }

  // the width of a piece's contact shadow and its centre's offset from the card's: what its artwork's
  // bottom covers (span, from the export), a little wider; the whole card's width without it
  footprint(L, p) {
    if (!L.span) return [p.w * 0.95, 0];
    const [u0, u1] = L.span, w = (u1 - u0) * p.w;
    return [w * 1.15 + 6, ((u0 + u1) / 2 - 0.5) * p.w];
  }

  // a piece on the stage floor: its soft contact shadow, on the felt under it. It's laid on the floor
  // each frame by the ride (Ride.contacts(): it stays on the snow when the piece hops or flies, fading
  // as it rises), so it hangs off the stage's root, not the piece
  ground(n) {
    const [sw, sx] = this.footprint(n.L, n.p);
    const cs = new THREE.Mesh(new THREE.PlaneGeometry(sw, THREE.MathUtils.clamp(sw * 0.22, 16, 44)),
      new THREE.MeshBasicMaterial({ map: this.blob, color: 0, transparent: true, opacity: 0, depthWrite: false }));
    cs.rotation.x = -Math.PI / 2;
    cs.userData.contact = true; cs.visible = false;
    this.root.add(cs);
    this.add(n.L.z - 0.5, cs);
    (this.contacts ||= []).push({ cs, n, dx: sx });
  }

  // a set piece that bends to the line: each column moved by how far the track under it departs from
  // the line it was drawn along (a straight line through the set's own point, at slope `slope`)
  bendSet(n, setPos, anchorX, slope = 0) {
    const pos = n.bend.geo.attributes.position, a = pos.array, b = n.bend.base;
    const ox = setPos.x + n.group.position.x + n.card.position.x;
    for (let i = 0; i < pos.count; i++) {
      const wx = ox + b[i * 3];
      a[i * 3 + 1] = b[i * 3 + 1] + this.pathY(wx) - setPos.y - slope * (wx - anchorX);
    }
    pos.needsUpdate = true;
    n.bend.geo.computeBoundingSphere();
  }

  // a repeated piece: enough copies to cover the widest screen at its depth, moved along as the camera
  // goes (each copy's columns follow the line's height there; where a row starts or stops along the
  // line, the copy there is cut off square, like the rails going under the ice)
  rowPiece(L, p) {
    const R = L.row, P = R.id && this.periods[R.id] ? this.periods[R.id] : 0;
    const fy = R.fy || 0, ranged = R.from != null || R.to != null || (R.gaps && R.gaps.length > 0);
    const bend = fy > 0 || ranged || R.mirror;
    const [xa] = this.world(-3000, 540, L.z), [xb] = this.world(FRAME_W + 3000, 540, L.z);   // wide: the finale draws back
    const n = P > 0 ? Math.ceil((xb - xa + p.w) / P) + 1 : 1;
    const row = { L, p, P, fy, ax: R.ax || 0, ay: R.ay || 0, copies: [], xa, xb, allow: null, whole: !!R.whole, mirror: !!R.mirror };
    for (let i = 0; i < n; i++) {
      const { card, geo } = this.card(L, p.w, p.h, bend ? (R.twist ? SEGS_TWIST : SEGS) : 1);
      const grp = new THREE.Group();
      grp.add(card);
      grp.position.set(p.cx, p.cy, L.z);
      this.root.add(grp);
      const base = bend ? Float32Array.from(geo.attributes.position.array) : null;
      const uv = bend ? Float32Array.from(geo.attributes.uv.array) : null;
      row.copies.push({ grp, geo, base, uv, k: null, c0: null, c1: null });
    }
    if (L.pivot) {                        // a star or a ribbon on its thread sways (one copy: it hangs from the fly)
      const pv = this.world(L.pivot[0], L.pivot[1], L.z);
      const c = row.copies[0];
      c.grp.children[0].position.set(p.cx - pv[0], p.cy - pv[1], 0);
      c.grp.position.set(pv[0], pv[1], L.z);
      row.pivot = pv;
      this.nodes.set(L.name, { L, group: c.grp, card: c.grp.children[0], authored: c.grp.position.clone(), base: c.grp.position.clone(), p });
    }
    if (L.parent) {                       // a hanging piece's shadow hangs off it
      const P = this.nodes.get(L.parent);
      const c = row.copies[0];
      c.grp.position.set(p.cx, p.cy, L.z).sub(P.authored);
      P.group.add(c.grp);
      row.child = true;
    }
    this.rows.push(row);
  }

  // the camera has moved to (cx, cy) from the hero view: bring the rows along
  placeRows(cx, cy, cz = 0) {
    for (const row of this.rows) {
      if (row.child) continue;
      const { p, P } = row;
      const ox = row.ax * cx, oy = row.ay * cy, oz = row.ax * cz;
      if (P <= 0) {
        const c = row.copies[0];
        const bx = row.pivot ? row.pivot[0] : p.cx, by = row.pivot ? row.pivot[1] : p.cy;
        c.grp.position.set(bx + ox, by + oy, row.L.z + oz);
        if (row.fy && c.k !== 0) { this.bend(row, c, 0, -Infinity, Infinity); c.k = 0; }
        continue;
      }
      // the copies' places along the line: plain rows every P; a mirrored row alternates plain and
      // turned-over copies, each cut inside its solid part, so every join meets its own reflection.
      // (a shadow row follows its master's joins, shifted by its throw)
      const M = row.mirror ? this.masters[row.L.row.id] : null;
      const sx = M ? p.cx - M.p.cx : 0;
      const two = M ? 2 * M.p.w - 2 * M.tl - 2 * M.tr : 0, Dr = M ? M.p.w - 2 * M.tr : 0;
      const place = (k) => {
        if (!M) return [p.cx + k * P + ox, -Infinity, Infinity];
        const m = Math.floor(k / 2), odd = k - 2 * m;
        const mid = M.p.cx + ox + m * two + (odd ? Dr : 0);
        const w2 = M.p.w / 2;
        return odd ? [mid + sx, mid - w2 + M.tr + sx, mid + w2 - M.tl + sx] : [mid + sx, mid - w2 + M.tl + sx, mid + w2 - M.tr + sx];
      };
      const left0 = p.cx - p.w / 2 + ox, right0 = p.cx + p.w / 2 + ox;
      const k0 = Math.ceil((row.xa + cx - right0) / P) - (M ? 2 : 0), k1 = Math.floor((row.xb + cx - left0) / P) + (M ? 2 : 0);
      let i = 0;
      for (let k = k0; k <= k1 && i < row.copies.length; k++) {
        let [mid, c0, c1] = place(k);
        if (M && (c1 < row.xa + cx - p.w * 0.1 || c0 > row.xb + cx + p.w * 0.1)) continue;   // off screen
        const t0 = mid - p.w / 2, t1 = mid + p.w / 2;
        if (row.allow && row.whole) {     // a piece that is never cut: there or not, by its middle
          if (!row.allow.some(([a, b]) => mid >= a && mid <= b)) continue;
        } else if (row.allow) {           // the longest stretch of this copy the row is allowed on
          let best = 0, b0 = c0, b1 = c1;
          for (const [a, b] of row.allow) {
            const u0 = Math.max(a, t0, c0), u1 = Math.min(b, t1, c1);
            if (u1 - u0 > best) { best = u1 - u0; b0 = u0; b1 = u1; }
          }
          if (best < 2) continue;
          c0 = b0; c1 = b1;
        }
        if (c0 <= t0) c0 = -Infinity;
        if (c1 >= t1) c1 = Infinity;
        const c = row.copies[i++];
        c.grp.visible = true;
        c.grp.position.set(mid, p.cy + oy, row.L.z + oz);
        if (c.base && (c.k !== k || c.c0 !== c0 || c.c1 !== c1)) { this.bend(row, c, k, c0, c1, mid); c.k = k; c.c0 = c0; c.c1 = c1; }
        else if (!c.base && c.k !== k) { c.grp.children[0].scale.x = row.mirror && (k & 1) ? -1 : 1; c.k = k; }
      }
      for (; i < row.copies.length; i++) row.copies[i].grp.visible = false;
    }
  }

  // bend a row copy's columns to the line's height under them, and cut it off at c0 / c1 (world x);
  // a mirrored row turns every other copy over, so square-cut ends meet their own reflection
  bend(row, c, k, c0, c1, mid) {
    const pos = c.geo.attributes.position, a = pos.array, b = c.base;
    const uv = c.geo.attributes.uv, ua = uv.array;
    const cx = mid ?? row.p.cx + k * row.P, w = row.p.w, flip = row.mirror && (k & 1), T = row.twist;
    for (let i = 0; i < pos.count; i++) {
      const x = Math.max(c0, Math.min(c1, cx + b[i * 3]));
      a[i * 3] = x - cx;
      const u = c.uv[i * 2] + (x - cx - b[i * 3]) / w;
      ua[i * 2] = flip ? 1 - u : u;
      let y = b[i * 3 + 1];
      if (T && x > T.x0 && x < T.x1) {          // the corkscrew: the strip turned about its rail line
        const ph = (2 * Math.PI * (x - T.x0)) / (T.x1 - T.x0), cs = Math.cos(ph);
        y = T.ay + (y - T.ay) * cs + T.R * (1 - cs);
      }
      a[i * 3 + 1] = y + row.fy * this.pathY(x);
    }
    pos.needsUpdate = true; uv.needsUpdate = true;
    c.geo.computeBoundingSphere();
  }
}
