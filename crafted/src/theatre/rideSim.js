// The theatre's ride: the 3D game's Sim (same route, speeds and story beats), with two more for the
// stage, kept here so the 3D game is untouched:
//   the caribou crossing: on the tundra the train brakes to a stop before a herd on the line, waits
//     while it crosses, whistles, and goes on;
//   the celebration: at the North Pole the train stands longer while the town celebrates at the end
//     of the line, then the curtain;
//   goodnight: on the bedtime ride (endHere, set by the ride) the show ends at the North Pole: after
//     the sleigh has flown, 'goodnight' instead of the curtain and the next train;
//   Santa flies over: coming off the lake under the northern lights the train eases right down while
//     Santa's sleigh crosses the sky (src/theatre/ride.js skyRide), flyT is the time into it;
//   hot cocoa: in the forest the train slows right down for a while (the coach's side folds open
//     and the travellers are served; src/theatre/cocoa.js), cocoaT is the time into it.
import { Sim } from '../game/sim.js';
import { R } from '../world/route.js';

export const CARIBOU_R = R.TUNDRA + 520;    // where the loco stops for the herd
export const CROSS_HOLD = 9;                // seconds the herd takes to cross
export const CELEBRATE_AT = 5.5;            // seconds after arriving: the town celebrates
export const FINALE = 28;                   // seconds after arriving: the curtain (after Santa's sleigh has flown)
export const FLYBY_R = R.TUNDRA + 50, FLYBY_LEN = 9, FLYBY_V = 12;   // Santa flies over: where, how long, how slow
export const COCOA_R = 700, COCOA_LEN = 17.4, COCOA_V = 4;   // hot cocoa in the coach: where, how long, how slow
const BRAKE = 5;                            // cm/s^2, stopping for the herd
export const CLIMB_HURRY = 1.9;             // the long climb: this much quicker than the 3D game's crawl
export const BOOST = 2.4;                   // a held → fast-forwards the ride this much

export class RideSim extends Sim {
  start(seed) {
    super.start(seed);
    this.crossed = false;
    this.waitT = 0;
    this.cocoaT = null;
    this.flyT = null;
  }

  jump(r) {
    super.jump(r);
    this.crossed = r > CARIBOU_R + 1;
    this.waitT = 0;
    this.cocoaT = null;
    if (r > COCOA_R) this.done.add('cocoa');
    this.flyT = null;
    if (r > FLYBY_R) this.done.add('flyby');
  }

  targetSpeed(r, slope) {
    const t = super.targetSpeed(r, slope);
    return r > R.CLIMB && r < R.CREST ? t * CLIMB_HURRY : t;
  }

  step(dt) {
    if (this.boost && this.state === 'run') dt *= BOOST;   // (a grown-up holding →: everything along the line comes sooner)
    if (this.state === 'arrived') {          // a longer stay: the celebration
      this.t += dt;
      if (this.t > 4) this.fire('arrival-bell');
      if (this.t > CELEBRATE_AT) this.fire('celebrate');
      if (this.t > FINALE) {
        if (this.endHere) { this.state = 'goodnight'; this.t = 0; this.events('goodnight'); }
        else { this.state = 'fade'; this.t = 0; this.events('fade'); }
      }
      return;
    }
    if (this.state === 'goodnight') { this.t += dt; return; }   // (until someone asks for another ride)
    super.step(dt);
    if (this.state === 'run' && this.r >= COCOA_R && !this.done.has('cocoa')) { this.fire('cocoa'); this.cocoaT = 0; }
    if (this.cocoaT != null) {               // slow right down while the cocoa is out (back up to speed after)
      this.cocoaT += dt;
      if (this.cocoaT < COCOA_LEN - 2.5 && this.state === 'run') this.v = Math.max(COCOA_V, this.v - 8.1 * dt);
      if (this.cocoaT > COCOA_LEN) this.cocoaT = null;
    }
    if (this.state === 'run' && this.r >= FLYBY_R && !this.done.has('flyby')) { this.fire('flyby'); this.flyT = 0; }
    if (this.flyT != null) {                 // ease right down to watch Santa go over (and back up to speed after)
      this.flyT += dt;
      if (this.flyT < FLYBY_LEN - 2 && this.state === 'run') this.v = Math.max(FLYBY_V, this.v - 10 * dt);
      if (this.flyT > FLYBY_LEN) this.flyT = null;
    }
    if (this.state !== 'run' || this.crossed) return;
    const toGo = CARIBOU_R - this.r;
    if (toGo < 260) this.fire('caribou');
    if (toGo < 120) this.fire('caribou-brake');
    if (toGo < 160) {                         // brake so as to stand just short of the herd
      const vmax = Math.sqrt(2 * BRAKE * Math.max(0, toGo));
      if (this.v > vmax) this.v = vmax;
    }
    if (toGo <= 0.4) {
      this.r = Math.min(this.r, CARIBOU_R);
      this.v = 0;
      this.waitT += dt;
      if (this.waitT > CROSS_HOLD) { this.crossed = true; this.events('caribou-clear'); }
    }
  }
}
