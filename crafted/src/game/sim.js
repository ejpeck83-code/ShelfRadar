// The ride, ported from the sketch: the station wait (bell, whistle, all aboard), the run (steady
// through the forest, labouring up the climb, the crawl over the top, the fall down the drop,
// the slide across the ice), the brakes and the arrival. Speeds in cm/s (the sketch ran at 30 fps:
// cells per frame x 30).
import { R, railTop, lateralAt, skidAt, gradeAt, actAt, setJourney } from '../world/route.js';
import { clamp } from '../rng.js';

export class Sim {
  constructor(events) {
    this.events = events;              // (name) => void
    this.start(1);
  }

  start(seed) {
    setJourney(seed);
    this.seed = seed;
    this.state = 'title';
    this.t = 0;                         // time in this state
    this.r = R.START;
    this.v = 0;
    this.dist = 0;
    this.done = new Set();
    this.crumbs = [];
    // lay the path behind the train so the cars stand on the line at the station
    for (let x = R.START - 180; x <= R.START; x += 0.5) this.pushCrumb(this.posAt(x));
  }

  posAt(x) { return { x, y: railTop(x), z: lateralAt(x) + skidAt(x) }; }

  pushCrumb(p) {
    const c = this.crumbs, last = c[c.length - 1];
    const s = last ? last.s + Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) : 0;
    c.push({ x: p.x, y: p.y, z: p.z, s });
    if (c.length > 900) c.splice(0, c.length - 900);
  }

  // where the line is at arc distance d behind the loco centre (d < 0: ahead, from the route)
  path = (d) => {
    const c = this.crumbs, head = c[c.length - 1];
    if (d <= 0) {
      const p = this.posAt(this.r - d);
      return { x: p.x, y: p.y, z: p.z, roll: this.roll, yawOff: this.yawOff };
    }
    const s = head.s - d;
    let lo = 0, hi = c.length - 1;
    if (s <= c[0].s) return c[0];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m].s < s) lo = m; else hi = m; }
    const a = c[lo], b = c[hi], u = (s - a.s) / (b.s - a.s || 1);
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u, roll: 0, yawOff: 0 };
  };

  board() {
    if (this.state !== 'title') return false;
    this.state = 'wait'; this.t = 0;
    this.events('boarding');
    return true;
  }

  fire(name) { if (!this.done.has(name)) { this.done.add(name); this.events(name); } }

  targetSpeed(r, slope) {
    let t;
    if (r < R.CLIMB) t = 16.5;
    else if (r < R.CREST - 20) t = Math.max(8.1, 17.4 - Math.max(0, slope) * 48);
    else if (r < R.EDGE) t = 3.9;
    else if (r < R.CITY + 150) t = 23.4;
    else t = 18;
    return Math.min(t, Math.sqrt(Math.max(0, 2 * 1.44 * (R.STOP - r))));
  }

  step(dt) {
    this.t += dt;
    const r = this.r, slope = (gradeAt(r + 1) - gradeAt(r - 1)) * 0.5;
    switch (this.state) {
      case 'title':
        break;
      case 'wait':
        if (this.t > 1.0) this.fire('bell');
        if (this.t > 3.8) this.fire('whistle');
        if (this.t > 5.3) { this.state = 'run'; this.t = 0; this.events('depart'); }
        break;
      case 'run': {
        if (r >= R.EDGE && r < R.BOTTOM) this.v = Math.min(43.5, this.v + Math.max(3.6, -slope * 27) * dt);
        else if (r >= R.BOTTOM && r < R.ICE_END) this.v += (24 - this.v) * (1 - Math.exp(-dt * 0.12));
        else this.v += clamp(this.targetSpeed(r, slope) - this.v, -5.4 * dt, 2.7 * dt);
        if (r > R.STOP - 22 && this.v < 10.5) this.fire('brakes');
        if (r > R.STOP - 0.3 && this.v < 0.6) { this.v = 0; this.state = 'arrived'; this.t = 0; this.events('arrived'); }
        break;
      }
      case 'arrived':
        if (this.t > 4) this.fire('arrival-bell');
        if (this.t > 11) { this.state = 'fade'; this.t = 0; this.events('fade'); }
        break;
      case 'fade':
        if (this.t > 1.6) { this.start(this.seed + 1); this.events('restart'); }
        return;
    }
    // story beats along the line
    const act = actAt(this.r);
    if (this.state === 'run') {
      if (act !== 'station') this.fire(act);
      if (this.r > R.CREST + 4) this.fire('summit');
      if (this.r > R.EDGE + 2) this.fire('over-the-edge');
      if (this.r > R.ICE_END) this.fire('back-on-the-rails');
      if (this.r > R.CITY + 160) this.fire('north-pole');
    }
    // advance along the line (true arc length) and drop crumbs
    if (this.v > 0) {
      const e = 0.5, dy = (railTop(r + e) - railTop(r - e)) / (2 * e), dz = (lateralAt(r + e) + skidAt(r + e) - lateralAt(r - e) - skidAt(r - e)) / (2 * e);
      const dr = (this.v * dt) / Math.sqrt(1 + dy * dy + dz * dz);
      this.r += dr;
      this.dist += this.v * dt;
      const head = this.crumbs[this.crumbs.length - 1], p = this.posAt(this.r);
      if (Math.hypot(p.x - head.x, p.z - head.z) > 0.5) this.pushCrumb(p);
      // sliding on the ice: the body yaws into the slide and leans
      const sk = (skidAt(this.r + 2) - skidAt(this.r - 2)) / 4, sk2 = skidAt(this.r + 2) - 2 * skidAt(this.r) + skidAt(this.r - 2);
      this.yawOff = clamp(-sk * 0.5, -0.4, 0.4);
      this.roll = clamp(sk2 * 0.25, -0.08, 0.08);
    } else { this.yawOff = 0; this.roll = 0; }
  }

  // jump straight to a point of the ride (for the screenshot hooks)
  jump(r) {
    this.state = r <= R.START + 0.01 ? 'title' : 'run';
    this.r = r;
    this.crumbs = [];
    for (let x = r - 180; x <= r; x += 0.5) this.pushCrumb(this.posAt(x));
    const slope = (gradeAt(r + 1) - gradeAt(r - 1)) * 0.5;
    this.v = this.state === 'run' ? (r >= R.EDGE && r < R.BOTTOM ? 36 : r >= R.BOTTOM && r < R.ICE_END ? 22 : this.targetSpeed(r, slope)) : 0;
    this.dist = r * 1.0;
    for (const a of ['forest', 'climb', 'crest', 'plunge', 'ice', 'tundra', 'city']) if (r > 0 && actAt(r) !== a) this.done.add(a);
  }
}
