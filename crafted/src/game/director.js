// The camera director: shots like a model-railway photographer's, cut together like the film
// the sketch's director imitated. Every shot gives a position, a look point, a lens (fov), a
// focus distance and an aperture (how shallow the miniature focus is).
//   hero     the station composition (title, boarding)
//   pace     alongside the loco, low, moving with it
//   track    a camera set down by the line ahead; the train runs past
//   aerial   high and wide: the winding climb, the slide across the ice
//   chase    behind the last car, looking along the train
//   cab      from the cab, over the boiler, down the line
//   nose     on the buffer beam, the first-person drop
//   headon   low on the line ahead, the train coming at you
//   finale   the arrival at the North Pole
import * as THREE from 'three';
import { R, actAt, lateralAt, railTop, skidAt } from '../world/route.js';
import { groundAt } from '../world/terrain.js';
import { DEPART, ARRIVE, TREE } from '../world/world.js';
import { mulberry32 } from '../rng.js';

export const VIEWS = ['director', 'cab', 'chase', 'nose'];
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

export class Director {
  constructor(camera) {
    this.cam = camera;
    this.view = 0;
    this.shot = null;
    this.rnd = mulberry32(3);
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.lastKinds = [];
    this.out = { focus: 60, aperture: 4, letterbox: 0 };
    this.forcedKinds = ['hero', 'finale', 'nose', 'track*'];
  }

  setView(i) { this.view = i; this.shot = null; }

  // shots the story insists on (or the locked views), else null
  forced(sim) {
    const r = sim.r, act = actAt(r), st = sim.state;
    if (this.override) return this.override;
    if (this.view === 1) return 'cab';
    if (this.view === 2) return 'chase';
    if (this.view === 3) return 'nose';
    if (st === 'title' || st === 'wait') return 'hero';
    if (st === 'arrived' || st === 'fade' || (act === 'city' && r > R.STOP - 70)) return 'finale';
    if (r > R.CREST - 30 && r < R.EDGE + 60) return 'nose';            // over the top and down
    if (r >= R.EDGE + 60 && r < R.BOTTOM) return 'chase';
    if (r > R.ICE_END - 110 && r < R.ICE_END + 40) return 'track*';    // finding the rails again
    return null;
  }

  menu(sim) {
    const act = actAt(sim.r);
    const m = {
      forest: ['pace', 'track', 'aerial', 'chase', 'headon', 'cab', 'pace', 'track'],
      climb: ['aerial', 'pace', 'cab', 'aerial', 'track', 'chase'],
      ice: ['aerial', 'pace', 'aerial', 'chase'],
      tundra: ['pace', 'aerial', 'track', 'cab', 'headon'],
      city: ['track', 'pace', 'headon'],
    }[act] || ['pace'];
    let k, tries = 0;
    do { k = m[(this.rnd() * m.length) | 0]; } while (this.lastKinds.includes(k) && tries++ < 6);
    return k;
  }

  start(kind, sim, train) {
    const r = sim.r, side = this.rnd() < 0.5 ? -1 : 1;
    const s = { kind, age: 0, side, len: 7 + this.rnd() * 3 };
    if (kind === 'track' || kind === 'track*') {
      const ahead = sim.v > 1 ? Math.min(160, sim.v * 5.5) : 80;
      let x = r + ahead;
      if (kind === 'track*') { x = R.ICE_END + 18; s.side = -1; }
      const z = lateralAt(x) + s.side * (30 + this.rnd() * 16);
      s.at = v3(x, Math.max(groundAt(x, z), railTop(x) - 3) + 6 + this.rnd() * 5, z);
      s.len = Math.max(6, (x - r + 60) / Math.max(sim.v, 4));
    }
    if (kind === 'headon') {
      const x = r + Math.min(140, Math.max(60, sim.v * 5)), z = lateralAt(x) + s.side * 9;
      s.at = v3(x, railTop(x) + 4.5, z);
      s.len = Math.max(4, (x - r - 25) / Math.max(sim.v, 4));
    }
    if (kind === 'aerial') { s.len = 9 + this.rnd() * 3; s.dist = 105 + this.rnd() * 40; s.h = 62 + this.rnd() * 30; }
    this.shot = s;
    this.cut = true;
    this.lastKinds = [kind, ...this.lastKinds].slice(0, 2);
  }

  update(dt, t, sim, train) {
    const f = this.forced(sim), s = this.shot;
    if (f) { if (!s || s.kind !== f) this.start(f, sim, train); }
    else if (!s || s.age > s.len || this.forcedKinds.includes(s.kind)) this.start(this.menu(sim), sim, train);
    const sh = this.shot;
    sh.age += dt;
    const loco = train.loco, lp = loco.position;
    const fwd = v3(1, 0, 0).applyQuaternion(loco.quaternion); fwd.y = 0; fwd.normalize();
    const side = v3(-fwd.z, 0, fwd.x);
    const P = new THREE.Vector3(), L = new THREE.Vector3();
    let fov = 38, aperture = 4.5, focus = null, letter = 0, smooth = 0;
    switch (sh.kind) {
      case 'hero': {
        const d = Math.sin(t * 0.08) * 6;
        P.set(DEPART.x - 24 + d, 24 + Math.sin(t * 0.05) * 1.0, -62);
        L.set(DEPART.x - 12 + d * 0.5, 6.5, 12);
        fov = 34; aperture = 9; focus = P.distanceTo(lp) - 4;
        break;
      }
      case 'pace': {
        const k = Math.sin(sh.age * 0.12) * 6;
        P.copy(lp).addScaledVector(side, sh.side * 46).addScaledVector(fwd, -6 + k).add(v3(0, 11, 0));
        L.copy(lp).addScaledVector(fwd, 6).add(v3(0, 5.5, 0));
        fov = 34; aperture = 5; smooth = 6;
        break;
      }
      case 'track': case 'track*': {
        P.copy(sh.at);
        L.copy(lp).add(v3(0, 5, 0)).addScaledVector(fwd, 8);
        fov = 36; aperture = 5;
        break;
      }
      case 'headon': {
        P.copy(sh.at);
        L.copy(lp).add(v3(0, 6, 0));
        fov = 40; aperture = 5;
        break;
      }
      case 'aerial': {
        const k = sh.age / sh.len;
        P.copy(lp).addScaledVector(side, sh.side * sh.dist).addScaledVector(fwd, -60 + k * 50).add(v3(0, sh.h + k * 20, 0));
        L.copy(lp).addScaledVector(fwd, 40);
        fov = 40; aperture = 2.6; smooth = 3;
        break;
      }
      case 'chase': {
        const last = train.last.position;
        P.copy(last).addScaledVector(fwd, -34).addScaledVector(side, 9).add(v3(0, 19, 0));
        L.copy(lp).addScaledVector(fwd, 40).add(v3(0, 4, 0));
        fov = 42; aperture = 3; smooth = 5;
        focus = P.distanceTo(lp);
        break;
      }
      case 'cab': {
        // leaning out of the cab's side window, looking along the boiler and down the line
        P.set(-7.6, 10.4, -6.0).applyMatrix4(loco.matrixWorld);
        const ax = sim.r + 80;
        L.set(ax, railTop(ax) + 5, lateralAt(ax) + skidAt(ax) - 3.5);
        fov = 52; aperture = 2.6; focus = 30;
        break;
      }
      case 'nose': {
        P.set(13.8, 5.6, 0).applyMatrix4(loco.matrixWorld);
        const ax = sim.r + 60;
        L.set(ax, railTop(ax) + 2.5, lateralAt(ax) + skidAt(ax));
        fov = 62; aperture = 2.0; focus = 40;
        letter = sim.r > R.CREST - 10 && sim.r < R.BOTTOM ? 1 : 0;
        break;
      }
      case 'finale': {
        // across the line at the North Pole: the station, the loco at the buffers, elves, the great tree
        const by = railTop(ARRIVE.x) - 2.2;
        P.set(ARRIVE.x + 26 + Math.sin(t * 0.07) * 4, by + 16 + Math.sin(t * 0.05) * 0.8, -80);
        L.set(ARRIVE.x + 66, by + 17, 12);
        fov = 40; aperture = 6; focus = P.distanceTo(lp) - 2;
        letter = 1;
        break;
      }
    }
    if (this.camOverride) { const c = this.camOverride; P.set(c[0], c[1], c[2]); L.set(c[3], c[4], c[5]); fov = c[6] || 40; aperture = 0; this.cut = true; }
    // keep the camera above the ground and the cardboard
    const g = groundAt(P.x, P.z) + 2.5;
    if (P.y < g) P.y = g;
    if (this.cut || !smooth) { this.pos.copy(P); this.look.copy(L); this.cut = false; }
    else {
      const a = 1 - Math.exp(-dt * smooth);
      this.pos.lerp(P, a); this.look.lerp(L, Math.min(1, a * 1.6));
    }
    const cam = this.cam;
    cam.position.copy(this.pos);
    cam.lookAt(this.look);
    // on a tall (phone) screen keep most of the landscape picture's width: widen the lens
    if (cam.aspect < 1.5) fov = Math.min(78, (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.pow(1.6 / cam.aspect, 0.8)) * 180) / Math.PI);
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    this.out.focus = focus ?? this.pos.distanceTo(lp);
    this.out.aperture = aperture;
    this.out.letterbox = letter;
    this.out.kind = sh.kind;
    return this.out;
  }
}
