// Hot cocoa in the coach (theatre/pipeline/cocoa.py made the pieces). In the forest the train slows,
// the camera comes in close to the coach, and its side folds down like a pop-up book: inside, the
// travellers on their bench under the lamps. The conductor's arm reaches in with the pot and pours
// for each of them in turn; each gets a steaming mug and sips from it now and then. A tap on a mug
// drops a marshmallow into it. Then the side folds back up and the train goes on.
//   Everything here is a function of the beat's clock (the sim's cocoaT), so a picture can be taken
// at any moment of it; the sounds go off as the clock passes their moments.
import * as THREE from 'three';
import { COCOA_LEN } from './rideSim.js';

const OPEN = [1.6, 3.0], CLOSE = [14.8, 16.0], CAM = [0, 2.0, 15.4, 17.4];
const POT_IN = 3.0, SERVE0 = 4.0, SERVE = 2.2, POUR = 0.9, POT_OUT = 0.8;
const FOLD = 1.78;                        // how far the side folds down (radians: a little past flat)
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const backOut = (u) => { const s = 1.6; u -= 1; return u * u * ((s + 1) * u + s) + 1; };   // overshoots a little, settles

export class Cocoa {
  constructor(ride) {
    const st = (this.st = ride.st), meta = st.data.meta.cocoa;
    this.ride = ride; this.meta = meta;
    const N = (n) => st.nodes.get(n);
    this.side = N('coach_side'); this.back = N('coach_side_back'); this.inside = N('coach_inside');
    this.ok = !!(meta && this.side && this.back && this.inside);
    if (!this.ok) return;
    this.back.group.rotation.y = Math.PI;              // the flap's inner face (the side seen from inside)
    this.shown = [this.inside, N('coach_seats'), N('c_pot')].filter(Boolean);
    this.folk = meta.folk.map((f) => {
      const n = (k) => N(`c_${f.who}_${k}`);
      const o = { ...f, cup: f.mug, body: n('body'), rest: n('rest'), restL: n('restL'), mug: n('mug'), ph: f.who.length * 1.3 };   // (cup: the mug's frame point)
      this.shown.push(o.body);
      return o;
    });
    this.pot = N('c_pot');
    this.coach = ride.coach;
    this.glows = ['L09c_coach_glow', 'L09c_coach_halo'].map(N).filter(Boolean).map((n) => ({ mat: n.mat, op: n.L.opacity ?? 1 }));
    // the lamps' warm glow on the far wall
    this.lamps = meta.lamps.map(([x, y]) => {
      const z = this.inside.L.z + 0.5, w = st.wpp(z), [wx, wy] = st.world(x, y, z);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(70 * w, 70 * w), new THREE.MeshBasicMaterial({ map: st.blob, color: new THREE.Color('#ffc46a'), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.position.set(wx - this.coach.origin.x, wy - this.coach.origin.y, z);
      this.coach.group.add(m); m.renderOrder = 1e5; m.visible = false;
      return m;
    });
    // the steam off the mugs and the marshmallows: little cards in the coach (they ride with the train)
    const tex = (k) => st.data.meta.fx[k].map((n) => st.tex[n]);
    const steamTex = tex('cocoa_steam'), marshTex = tex('cocoa_marsh');
    const card = (t, order) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0, color: new THREE.Color(0.95, 0.95, 1) }));
      m.visible = false; m.renderOrder = order; return m;
    };
    this.steam = [];
    this.folk.forEach((f, i) => {
      for (let k = 0; k < 2; k++) {
        const m = card(steamTex[(i * 2 + k) % steamTex.length], f.mug.renderOrder ?? 0);
        this.coach.group.add(m);
        this.steam.push({ m, f, ph: k * 0.5 + i * 0.23, asp: m.material.map.image.height / m.material.map.image.width });
      }
    });
    this.marsh = Array.from({ length: 8 }, (_, i) => ({ m: card(marshTex[i % marshTex.length], 0), alive: false }));
    this.wppC = st.wpp(this.inside.L.z + 6);
    this.reset();
  }

  reset() {
    if (!this.ok) return;
    this.lastT = -1;
    this.apply(null, 0);
    for (const k of this.marsh) { k.alive = false; k.m.visible = false; if (k.m.parent) k.m.parent.remove(k.m); }
    this.kids(false);
  }

  // the mug arm's mug, in its own group's space (the right part of the arm picture, its top)
  mugLocal(n) {
    const g = n.card.children[0].geometry.parameters;
    return new THREE.Vector3(n.card.position.x + g.width * 0.28, n.card.position.y + g.height * 0.08, 1);
  }

  // where the beat is at time T (null: closed, nothing showing)
  apply(T, t) {
    if (!this.ok) return;
    const on = T != null;
    const open = on ? backOut(smooth(OPEN[0], OPEN[1], T) ** 0.8) * (1 - smooth(CLOSE[0], CLOSE[1], T)) : 0;
    const th = FOLD * open;
    this.side.group.rotation.x = th;
    this.side.card.visible = th < Math.PI / 2;
    this.back.group.visible = th >= Math.PI / 2;
    const see = open > 0.002;
    for (const n of this.shown) n.group.visible = see;
    for (const m of this.lamps) { m.visible = see; m.material.opacity = 0.34 * open * (1 + 0.06 * Math.sin(t * 9 + m.position.x)); }
    for (const g of this.glows) g.mat.opacity = g.op * (1 - Math.min(1, open * 1.4));
    // the conductor's arm: in at the coach's back end (it stands on the platform there), along to each
    // mug in turn, pours, and back out
    const P = this.pot, w = this.st.wpp(P.L.z);
    const end = SERVE0 + SERVE * this.folk.length;
    const x0 = (this.meta.side[0] - 52 - this.meta.pot.pin[0]) * w;          // its shoulder at the platform
    const xs = this.folk.map((f) => (f.cup[0] - this.meta.pot.spout[0]) * w);   // its spout over each mug
    let px = x0, tilt = 0;
    if (on && T >= POT_IN) {
      if (T < SERVE0) px = x0 + (xs[0] - x0) * smooth(POT_IN, SERVE0, T);
      else if (T < end) {
        const i = Math.min(this.folk.length - 1, Math.floor((T - SERVE0) / SERVE)), u = T - SERVE0 - i * SERVE;
        const from = i ? xs[i - 1] : xs[0];
        px = from + (xs[i] - from) * smooth(0, 0.6, u);
        tilt = smooth(0.6, 0.85, u) * (1 - smooth(0.6 + POUR, 0.9 + POUR, u)) * (0.38 + 0.04 * Math.sin(t * 20));
      } else px = xs[xs.length - 1] + (x0 - xs[xs.length - 1]) * smooth(end, end + POT_OUT, T);
    }
    P.group.position.x = P.base.x + px;
    P.group.rotation.z = -tilt;
    P.group.visible = see && on && T >= POT_IN && T < end + POT_OUT;
    // the travellers: a mug each once poured, sipped now and then
    this.folk.forEach((f, i) => {
      const served = on && T >= SERVE0 + SERVE * i + 0.6 + POUR;
      f.mug.group.visible = served; f.restL.group.visible = !served;
      const s = served ? Math.max(0, Math.sin((t + f.ph) * 1.8)) ** 3 : 0;   // up to the mouth, down again
      f.mug.group.rotation.z = 0.42 * s;
      f.body.group.rotation.z = 0.01 * Math.sin(t * 0.9 + f.ph);
    });
  }

  // each frame: where the beat is, the sounds as it passes their moments, the steam and marshmallows
  update(dt, t) {
    if (!this.ok) return;
    const T = this.ride.sim.cocoaT;
    this.apply(T, t);
    const S = this.ride.hooks.sfx, L = this.lastT;
    const passed = (m) => T != null && L < m && T >= m;
    if (S) {
      if (passed(OPEN[0] + 0.1)) S.play('fold');
      if (passed(CLOSE[0] + 0.1)) S.play('fold');
      this.folk.forEach((f, i) => {
        const p0 = SERVE0 + SERVE * i + 0.6;
        if (passed(p0 + 0.1)) S.play('pour');
        if (passed(p0 + POUR)) {
          S.play('pop');
          if (this.ride.hooks.sparkle) this.ride.hooks.sparkle(f.mug.group.localToWorld(this.mugLocal(f.mug)), 10);
        }
      });
    }
    this.lastT = T == null ? -1 : T;
    // steam off the served mugs: wisps rising, swaying, fading, again and again
    const w = this.wppC;
    for (const s of this.steam) {
      const vis = s.f.mug.group.visible && this.side.group.rotation.x > 0.05;
      s.m.visible = vis;
      if (!vis) continue;
      const u = ((t * 0.45 + s.ph) % 1 + 1) % 1;
      const p = this.coach.group.worldToLocal(s.f.mug.group.localToWorld(this.mugLocal(s.f.mug)));
      const hgt = 34 * w;
      s.m.position.set(p.x + Math.sin(t * 2 + s.ph * 6) * 3 * w, p.y + 10 * w + u * 26 * w, p.z + 0.5);
      s.m.scale.set(hgt / s.asp * (0.8 + 0.4 * u), hgt, 1);
      s.m.material.opacity = 0.85 * Math.sin(Math.PI * u);
      s.m.renderOrder = s.f.mug.card.children[0].renderOrder + 0.02;
    }
    for (const k of this.marsh) {
      if (!k.alive) continue;
      k.age += dt;
      const u = Math.min(1, k.age / 0.45);
      const y = k.y1 + (k.y0 - k.y1) * (1 - u * u);                 // falls in
      const bob = u >= 1 ? Math.max(0, 1 - (k.age - 0.45) / 0.5) : 1;
      k.m.position.set(k.x, u >= 1 ? k.y1 + Math.sin((k.age - 0.45) * 18) * 2 * k.w * bob : y, k.z);
      k.m.scale.set(k.s, k.s, 1);
      k.m.rotation.z = k.spin * (1 - u);
      k.m.material.opacity = k.age > 1.6 ? Math.max(0, 1 - (k.age - 1.6) / 0.4) : 1;
      if (k.age > 2) { k.alive = false; k.m.visible = false; k.m.parent && k.m.parent.remove(k.m); }
    }
  }

  // a marshmallow into the mug (a tap on it); the arm's group carries it, so it rides with the sips
  marshmallow(node) {
    const k = this.marsh.find((q) => !q.alive);
    if (!k || !node) return false;
    const w = this.st.wpp(node.L.z), mug = this.mugLocal(node);
    node.group.add(k.m);
    Object.assign(k, { alive: true, age: 0, w, x: mug.x + (Math.random() - 0.5) * 8 * w, y0: mug.y + 60 * w, y1: mug.y - 2 * w, z: mug.z + 0.2, s: (13 + Math.random() * 4) * w, spin: (Math.random() - 0.5) * 3 });
    k.m.visible = true; k.m.material.opacity = 1;
    k.m.renderOrder = node.card.children[0].renderOrder + 0.01;
    k.m.position.set(k.x, k.y0, k.z);
    return true;
  }

  // the North Pole children have mugs too, for the celebration
  kids(on) {
    for (const kid of ['child_red', 'child_green']) {
      const m = this.st.nodes.get(`p_${kid}_mug`), a = this.st.nodes.get(`p_${kid}_arm_R`);
      if (!m || !a) continue;
      m.group.visible = on; a.group.visible = !on;
    }
  }

  // the camera: in close on the coach while the cocoa is out (the inside's middle, its size)
  view() {
    const T = this.ok ? this.ride.sim.cocoaT : null;
    if (T == null) return null;
    const k = smooth(CAM[0], CAM[1], T) * (1 - smooth(CAM[2], CAM[3], T));
    if (k < 0.001) return null;
    const p = this.inside.group.getWorldPosition(new THREE.Vector3());
    return { x: p.x, y: p.y, z: p.z, w: this.inside.p.w, h: this.inside.p.h, k };
  }
}

export { COCOA_LEN };
