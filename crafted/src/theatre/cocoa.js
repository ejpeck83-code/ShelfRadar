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
const HOLD = 0.34, TIP = 0.68;           // the pot: held up (radians), and how far it tips to pour (from above the cup)
const ZAXIS = new THREE.Vector3(0, 0, 1);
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
    this.cond = N('c_conductor'); this.pot = N('c_pot'); this.condArm = N('c_conductor_arm');
    this.crew = ['tray', 'jar', 'towel'].map((w) => N('c_crew_' + w)).filter(Boolean);   // the rest of the cocoa crew
    this.slider = N('c_crew_slide');
    this.shown = [this.inside, N('coach_seats')].filter(Boolean);
    this.coach = ride.coach;
    // (the pieces stand where they were laid out until the train moves: local points can be read now)
    st.root.updateMatrixWorld(true);
    const localOf = (node, [fx, fy], z) => { const [wx, wy] = st.world(fx, fy, z); return node.group.worldToLocal(new THREE.Vector3(wx, wy, z)); };
    this.folk = meta.folk.map((f) => {
      const n = (k) => N(`c_${f.who}_${k}`);
      const o = { ...f, body: n('body'), rest: n('rest'), cupArm: n('cup'), mug: n('mug'), ph: f.who.length * 1.3 };
      o.mouthLocal = localOf(o.mug, f.mouth, o.mug.L.z);          // the cup's mouth, in its arm's own space
      this.shown.push(o.body);
      return o;
    });
    this.spoutLocal = this.pot ? localOf(this.pot, meta.pot.spout, this.pot.L.z) : null;
    this.condArmRest = (-14 * Math.PI) / 180;
    // the cocoa pouring: a soft brown ribbon from the spout to the cup
    this.stream = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: st.blob, color: new THREE.Color('#4a2716'), transparent: true, depthWrite: false, opacity: 0.95 }));
    this.stream.visible = false; st.root.add(this.stream);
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

  // a mug's mouth, in its arm's own space (the travellers' measured; the children's estimated)
  mugLocal(n) {
    const f = this.folk && this.folk.find((q) => q.mug === n || q.cupArm === n);
    if (f) return f.mouthLocal.clone();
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
    // the conductor: in from the back platform, along the aisle to each cup in turn, tips the pot and
    // pours, on to the next, and out at the front end
    const C = this.cond, P = this.pot, W = this.meta.walk;
    const end = SERVE0 + SERVE * this.folk.length;
    let x = null, tilt = 0, moving = false;
    if (C) {
      const w = this.st.wpp(C.L.z), xin = C.base.x + W.in * w, xout = C.base.x + W.out * w;
      // where he stands to pour for each of them: the pot tipped, its spout just over that cup's mouth
      const tipped = new THREE.Vector3().copy(this.spoutLocal).applyAxisAngle(ZAXIS, HOLD - TIP).add(P.base);
      const pourX = (i) => {
        const f = this.folk[i], arm = f.cupArm.group.visible ? f.cupArm : f.mug;
        const m = this.coach.group.worldToLocal(arm.group.localToWorld(f.mouthLocal.clone()));
        return m.x - tipped.x - 2 * w;
      };
      x = xin;
      if (on) {
        if (T < SERVE0) { x = xin + (pourX(0) - xin) * smooth(POT_IN - 0.4, SERVE0, T); moving = T > POT_IN - 0.4; }
        else if (T < end) {
          const i = Math.min(this.folk.length - 1, Math.floor((T - SERVE0) / SERVE)), u = T - SERVE0 - i * SERVE;
          const from = i ? pourX(i - 1) : pourX(0);
          x = from + (pourX(i) - from) * smooth(0, 0.6, u);
          moving = i > 0 && u < 0.6;
          tilt = smooth(0.6, 0.85, u) * (1 - smooth(0.6 + POUR, 0.9 + POUR, u));
        } else { const u = smooth(end, end + POT_OUT + 0.7, T), x0 = pourX(this.folk.length - 1); x = x0 + (xout - x0) * u; moving = u > 0 && u < 1; }
      }
      C.group.visible = see && on && T >= POT_IN - 0.4 && T < end + POT_OUT + 0.8;
      // the rest of the crew along the aisle with him (where he was, or will be, a moment before or after,
      // a step ahead or behind him): the tray penguin half a serve ahead (between this cup and the next, and
      // off out of the front door before the last pour, so he never stands past the end of the car), the
      // jar and towel penguins behind
      const walkX = (Tq) => {
        if (Tq < SERVE0) return xin + (pourX(0) - xin) * smooth(POT_IN - 0.4, SERVE0, Tq);
        if (Tq < end) { const i = Math.min(this.folk.length - 1, Math.floor((Tq - SERVE0) / SERVE)), u = Tq - SERVE0 - i * SERVE, from = i ? pourX(i - 1) : pourX(0); return from + (pourX(i) - from) * smooth(0, 0.6, u); }
        const u = smooth(end, end + POT_OUT + 0.7, Tq), x0 = pourX(this.folk.length - 1); return x0 + (xout - x0) * u;
      };
      this.crew.forEach((n, j) => {
        const Tq = T + [0.5 * SERVE, -0.35, -0.7][j];
        n.group.visible = see && on && Tq >= POT_IN - 0.4 && Tq < end + POT_OUT + 0.8;
        if (!n.group.visible) return;
        const a = walkX(Tq + 0.05) !== walkX(Tq) ? 1 : 0;              // (walking: a waddle)
        n.group.position.x = walkX(Tq) + [0, -150, -290][j] * w;
        n.group.position.y = n.base.y + a * Math.abs(Math.sin(t * 9 + j * 1.3)) * 4 * w;
        n.group.rotation.z = a * 0.05 * Math.sin(t * 9 + j * 1.3) + 0.01 * Math.sin(t * 1.4 + j);
      });
      // the belly-slider: once everyone's served, down the aisle on his tummy, whee
      if (this.slider) {
        const u = (T - (end + POT_OUT + 0.4)) / 1.6;
        this.slider.group.visible = see && on && u > 0 && u < 1;
        if (this.slider.group.visible) {
          this.slider.group.position.x = xin - 260 * w + (xout - xin + 520 * w) * u;
          this.slider.group.rotation.z = 0.05 * Math.sin(u * 30);
        }
      }
      C.group.position.x = x;
      C.group.position.y = C.base.y + (moving ? Math.abs(Math.sin(t * 9)) * 3 * w : 0);
      C.group.rotation.z = moving ? 0.035 * Math.sin(t * 9) : 0.008 * Math.sin(t * 1.3);
      if (this.condArm) this.condArm.group.rotation.z = this.condArmRest + (moving ? 0.18 * Math.sin(t * 9 + 1) : 0.03 * Math.sin(t * 1.7));
      // the pot: held up as he walks, tipped over the cup to pour
      if (P) P.group.rotation.z = HOLD - TIP * tilt + (tilt > 0.9 ? 0.03 * Math.sin(t * 20) : 0);
    }
    this.tilt = tilt;
    // the travellers: holding out their cups; full once poured, sipped now and then
    this.folk.forEach((f, i) => {
      const served = on && T >= SERVE0 + SERVE * i + 0.6 + POUR * 0.8;
      f.mug.group.visible = served; f.cupArm.group.visible = !served;
      const s = served ? Math.max(0, Math.sin((t + f.ph) * 1.8)) ** 3 : 0;   // up to the mouth, down again
      f.mug.group.rotation.z = 0.42 * s;
      f.cupArm.group.rotation.z = 0.03 * Math.sin(t * 1.4 + f.ph);          // (held out, waiting)
      f.body.group.rotation.z = 0.01 * Math.sin(t * 0.9 + f.ph);
    });
    this.pouring = on && T >= SERVE0 && T < end ? Math.min(this.folk.length - 1, Math.floor((T - SERVE0) / SERVE)) : -1;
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
        if (passed(p0 + POUR * 0.8)) S.play('plip');          // (full)
      });
      // the jar penguin drops a marshmallow into each cup as he comes by it; the slider goes whee
      const end_ = SERVE0 + SERVE * this.folk.length;
      this.folk.forEach((f, i) => {
        const at = i < this.folk.length - 1 ? SERVE0 + SERVE * (i + 1) + 0.25 : end_ + 0.55;
        if (passed(at) && f.mug.group.visible) { this.marshmallow(f.mug); S.play('plip'); }
      });
      if (passed(end_ + POT_OUT + 0.4)) { S.play('squeak'); S.play('whoosh'); }
    }
    this.lastT = T == null ? -1 : T;
    // the pour: cocoa from the spout down into the cup while the pot is tipped
    const sm = this.stream;
    sm.visible = false;
    if (this.tilt > 0.6 && this.pouring >= 0 && this.spoutLocal && this.cond && this.cond.group.visible) {
      const f = this.folk[this.pouring];
      const a = this.pot.group.localToWorld(this.spoutLocal.clone());
      const arm = f.cupArm.group.visible ? f.cupArm : f.mug;
      const b = arm.group.localToWorld(f.mouthLocal.clone());
      const len = a.distanceTo(b), w = this.st.wpp(a.z);
      sm.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(a.z, b.z) + 0.3);
      sm.rotation.z = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
      sm.scale.set((5 + Math.sin(t * 30)) * w, len * 1.15, 1);
      sm.renderOrder = this.pot.card.children[0].renderOrder + 0.01;
      sm.visible = a.y - b.y > 6 * w;               // (the spout right at the rim: nothing to see falling)
    }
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
