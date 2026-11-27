// The end of the line (theatre/pipeline/town.py laid it out): Santa stands by his sleigh under the
// giant tree, waving; the toys in the pile by the elves hop one by one into his open sack (each lands
// with the next note up the scale); the sack is tied shut; Santa hops up into his seat, takes the reins
// and rings his bell; then the whole team takes off, up across the moon and away, glitter trailing,
// and the curtain comes down.
//   Everything is a function of the time since the train arrived, so a picture can be taken at any
// moment of it; the sounds go off as the clock passes their moments.
import * as THREE from 'three';

export const TOSS0 = 8.0, TOSS_GAP = 0.62, TOSS_T = 0.85, TIE = 15.5, HOP = [16.2, 17.1], BELL = [17.6, 19.2], FLY = [19.6, 26.8];
export const CAPTIONS = [[8.0, 'Into the sack!'], [16.2, 'Santa climbs aboard!'], [19.6, 'Up and away!']];
const MOON = [1395, 225];                 // the moon on the hero frame (it hangs from the fly: it stays there)
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const qb = (a, b, c, u) => a.clone().multiplyScalar((1 - u) * (1 - u)).addScaledVector(b, 2 * u * (1 - u)).addScaledVector(c, u * u);

export class Finale {
  constructor(ride) {
    const st = (this.st = ride.st);
    this.ride = ride;
    const N = (n) => st.nodes.get(n);
    this.sleigh = N('N65_sleigh'); this.stand = N('N66_santa_stand'); this.sit = N('N66_santa_sit');
    this.ok = !!(this.sleigh && this.stand && this.sit && st.sets.get('np_finale'));
    if (!this.ok) return;
    this.set = st.sets.get('np_finale').group;
    this.sackOpen = N('N66_sack_open'); this.sackClosed = N('N66_sack_closed');
    this.wave = N('N66_santa_stand_wave'); this.reach = N('N66_santa_stand_reach');
    this.bell = N('N66_santa_sit_bell'); this.sitWave = N('N66_santa_sit_wave'); this.reins = N('N66_santa_sit_reins');
    this.toys = [...st.nodes.values()].filter((n) => n.L.santa && n.L.santa.toy != null).sort((a, b) => a.L.santa.toy - b.L.santa.toy);
    this.team = ['N65_caribou_0', 'N65_caribou_1'].map(N).filter(Boolean);
    // shadows thrown on the snow by the sleigh and its team: they stay behind when it flies
    this.groundShadows = [...st.nodes.values()].filter((n) => /^N6[56]_.*_shadow$/.test(n.L.name));
    this.lastT = -1;
    this.reset();
  }

  reset() {
    if (!this.ok) return;
    this.path = null; this.lastT = -1; this.lastGT = null;
    this.apply(0, 0);
  }

  // set-local position of a node's card middle (the sack's mouth, the seat)
  local(n, dy = 0) {
    const p = n.card.getWorldPosition(new THREE.Vector3());
    p.y += dy;
    return this.set.worldToLocal(p);
  }

  // the flight: lift off, across the moon (deeper in, so smaller), on up and away off the frame
  flightPath() {
    const cam = this.ride.hooks.camera, st = this.st;
    const P0 = this.sleigh.base.clone();
    const zS = this.sleigh.L.z, w = st.wpp(zS);
    // the moon's place in the world: where its frame point is, carried with the camera like the fly
    const [mx, my] = st.world(MOON[0], MOON[1], -900);
    const moon = new THREE.Vector3(mx, my, -900).add(cam ? cam.position.clone().sub(new THREE.Vector3(-160, 100, 800)) : new THREE.Vector3());
    const camPos = cam ? cam.position.clone() : new THREE.Vector3(-160, 100, 800);
    const zm = zS - 420;                                       // in front of the moon, further off than the tree
    const Pm = this.set.worldToLocal(camPos.clone().lerp(moon, (zm - camPos.z) / (moon.z - camPos.z)));
    const P1 = P0.clone().add(new THREE.Vector3(60 * w, 260 * w, -120));
    const dir = Pm.clone().sub(P1).normalize();
    const P2 = Pm.clone().addScaledVector(dir, 900 * w); P2.z = zm - 380;
    const C2 = Pm.clone().addScaledVector(dir, 380 * w);
    return { P0, P1, Pm, C2, P2 };
  }

  // where everything is at time T since the train arrived (0: at rest)
  apply(T, t) {
    if (!this.ok) return;
    const st = this.st;
    // the toys: each hops from the pile into the sack in turn
    const mouth = this.local(this.sackOpen, 0.28 * this.sackOpen.p.h);
    this.toys.forEach((n, i) => {
      const t0 = TOSS0 + i * TOSS_GAP, u = clamp01((T - t0) / TOSS_T);
      const g = n.group;
      if (u <= 0) { g.position.copy(n.base); g.rotation.z = 0; g.scale.set(1, 1, 1); g.visible = true; return; }
      if (u >= 1) { g.visible = false; return; }
      g.visible = true;
      const w = st.wpp(n.L.z), hgt = (150 + 20 * (i % 3)) * w;
      const p = n.base.clone().lerp(mouth, u);
      p.y += hgt * Math.sin(Math.PI * u);
      g.position.copy(p);
      g.rotation.z = (i % 2 ? -1 : 1) * 2 * Math.PI * u * 0.75;
      const s = u > 0.82 ? 1 - (u - 0.82) / 0.18 : 1;
      g.scale.set(s, s, 1);
    });
    // the sack: bulges as each toy lands; tied shut when they're all in
    const landed = this.toys.reduce((a, n, i) => a + (T >= TOSS0 + i * TOSS_GAP + TOSS_T ? 1 : 0), 0);
    const lastLand = TOSS0 + (landed - 1) * TOSS_GAP + TOSS_T;
    const bulge = landed ? Math.max(0, 1 - (T - lastLand) / 0.3) * 0.08 : 0;
    this.sackOpen.group.visible = T < TIE; this.sackClosed.group.visible = T >= TIE;
    const sk = T < TIE ? this.sackOpen : this.sackClosed;
    sk.group.scale.set(1 + bulge * 0.6, 1 + bulge, 1);
    // Santa: standing and waving; up into his seat; the reins and his bell; waving as they fly
    // (the hop: his feet from where he stands to where they are in the seat, in an arc; at the top of it
    //  the standing Santa gives way to the sitting one, which drops into the seat)
    const hu = clamp01((T - HOP[0]) / (HOP[1] - HOP[0]));
    const seatAt = this.sleigh.base.clone().add(this.sit.base), standAt = this.stand.base;
    const w = st.wpp(this.stand.L.z), up = 150 * w * Math.sin(Math.PI * hu);
    this.stand.group.visible = hu < 0.5;
    this.sit.group.visible = hu >= 0.5;
    this.stand.group.position.copy(standAt).lerp(seatAt, hu);
    this.stand.group.position.y += up;
    this.stand.group.rotation.z = hu > 0 ? 0.2 * Math.sin(Math.PI * hu) : 0.012 * Math.sin(t * 1.1);
    this.sit.group.position.copy(this.sit.base).addScaledVector(standAt.clone().sub(seatAt), 1 - hu);
    this.sit.group.position.y += up;
    this.sit.group.rotation.z = 0.01 * Math.sin(t * 1.3);
    if (this.wave) this.wave.group.rotation.z = (T > 5 ? 1 : 0.3) * (0.35 * Math.sin(t * 6.5)) + 0.1;
    if (this.reach) this.reach.group.rotation.z = (-8 + 6 * Math.sin(t * 1.7)) * Math.PI / 180;
    const flying = T >= FLY[0];
    if (this.bell) {
      this.bell.group.visible = !flying;
      const ring = T > BELL[0] && T < BELL[1] ? Math.sin((T - BELL[0]) * 2 * Math.PI * 4.5) * 0.4 : 0;
      this.bell.group.rotation.z = (-10 * Math.PI) / 180 + ring;
    }
    if (this.sitWave) { this.sitWave.group.visible = flying; this.sitWave.group.rotation.z = 0.35 * Math.sin(t * 6.5) + 0.15; }
    if (this.reins) this.reins.group.rotation.z = 0.04 * Math.sin(t * 2.2) + (flying ? -0.12 : 0);
    // the flight
    const fu = clamp01((T - FLY[0]) / (FLY[1] - FLY[0]));
    for (const s of this.groundShadows) if (!s.L.parent || s.L.parent === 'N65_sleigh') s.group.visible = fu <= 0;
    if (fu <= 0) { this.sleigh.group.position.copy(this.sleigh.base); this.sleigh.group.rotation.z = 0; this.path = null; return; }
    if (!this.path) this.path = this.flightPath();
    const P = this.path, e = fu ** 1.5;                        // slow off the snow, faster as it goes
    const pos = e < 0.62 ? qb(P.P0, P.P1, P.Pm, e / 0.62) : qb(P.Pm, P.C2, P.P2, (e - 0.62) / 0.38);
    this.sleigh.group.position.copy(pos);
    this.sleigh.group.rotation.z = 0.14 * smooth(0, 0.15, fu) + 0.03 * Math.sin(t * 3);   // nose up
    for (const c of this.team) c.group.rotation.z += 0.06 * Math.sin(t * 9 + c.L.z);      // the team galloping on the air
  }

  // each frame: where it all is, the sounds and captions as the clock passes them, the glitter trail
  update(dt, t) {
    if (!this.ok) return;
    const sim = this.ride.sim;
    const T = sim.state === 'arrived' ? sim.t : sim.state === 'fade' || sim.state === 'goodnight' ? FLY[1] + 1 : 0;
    this.apply(T, t);
    if (sim.state === 'goodnight') this.moonlit(sim.t, t, dt);
    const S = this.ride.hooks.sfx, L = this.lastT;
    const passed = (m) => L < m && T >= m;
    if (T > 0 && S) {
      this.toys.forEach((n, i) => {
        if (passed(TOSS0 + i * TOSS_GAP)) S.play('pop');
        if (passed(TOSS0 + i * TOSS_GAP + TOSS_T * 0.9)) S.play('chime', i);
      });
      if (passed(TIE)) { S.play('jingle'); this.spark(this.sackClosed, 12); }
      if (passed(HOP[0])) S.play('boing');
      if (passed(HOP[1] - 0.1)) S.play('thud');
      for (const k of [0, 0.5, 1.0]) if (passed(BELL[0] + 0.05 + k)) S.play('ding');
      if (passed(FLY[0])) { S.play('jingle'); this.nextTrail = 0; }
      if (T >= FLY[0] && T < FLY[1] && (this.nextJ = (this.nextJ ?? 0) - dt) <= 0) { this.nextJ = 0.9; S.play('jingle'); }
      for (const [m, text] of CAPTIONS) if (passed(m) && this.ride.hooks.caption) this.ride.hooks.caption(text);
    }
    if (T >= FLY[0] && T < FLY[1] && (this.nextTrail = (this.nextTrail ?? 0) - dt) <= 0) {   // glitter off the runners
      this.nextTrail = 0.07;
      this.spark(this.sleigh, 3, -0.3);
    }
    this.lastT = T;
  }

  // goodnight: Santa's sleigh glides in from the left and drifts slowly across the moon, far off, rocking
  // a little (it's placed on the line from the camera to the moon each frame: the moon hangs from the
  // fly and stays put on the screen while the camera rises)
  moonlit(gt, t, dt) {
    const cam = this.ride.hooks.camera;
    if (!cam) return;
    const st = this.st, zg = this.sleigh.L.z - 800;
    const [mx, my] = st.world(MOON[0], MOON[1], -900);
    const moon = new THREE.Vector3(mx, my, -900).add(cam.position.clone().sub(new THREE.Vector3(-160, 100, 800)));
    const at = cam.position.clone().lerp(moon, (zg - cam.position.z) / (moon.z - cam.position.z));
    const fp = (2 * (cam.position.z - zg) * Math.tan((15 * Math.PI) / 180)) / 1080;   // world units per frame px there
    const R = 270 * fp;                                          // (the moon's radius)
    at.x += R * (-2.6 + 2.3 * smooth(0, 9, gt) + 0.012 * Math.max(0, gt - 9));
    at.y += R * (0.22 + 0.04 * Math.sin(gt * 1.1));            // (above the tree's star, across the moon's middle)
    this.sleigh.group.position.copy(this.set.worldToLocal(at));
    this.sleigh.group.rotation.z = 0.04 * Math.sin(gt * 1.1 + 0.6);
    const S = this.ride.hooks.sfx;
    if (S && this.lastGT != null && this.lastGT < 1.5 && gt >= 1.5) S.play('jingle');
    this.lastGT = gt;
    if ((this.nextTwinkle = (this.nextTwinkle ?? 0) - dt) <= 0) { this.nextTwinkle = 0.6; this.spark(this.sleigh, 2, -0.3); }
  }

  // how far a narrow screen should turn from the tree toward the sack (while the toys go in)
  focus() {
    if (!this.ok || this.ride.sim.state !== 'arrived') return 0;
    const T = this.ride.sim.t;
    return smooth(6, 8, T) * (1 - smooth(16, 18, T));
  }

  spark(n, k, dy = 0) {
    if (!this.ride.hooks.sparkle) return;
    const p = n.card.getWorldPosition(new THREE.Vector3());
    p.y += dy * n.p.h; p.x -= n.p.w * 0.3 * (dy ? 1 : 0);
    this.ride.hooks.sparkle(p, k);
  }
}
