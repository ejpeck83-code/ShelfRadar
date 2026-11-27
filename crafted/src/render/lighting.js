// Lighting the set like a dark photo studio: a soft blue moon (shadows), a faint fill, a reflection
// environment of a dim studio, and the practicals: little real lights in the diorama (lamps,
// windows, lanterns, the coaches) shared out to a pool of point lights near the camera.
import * as THREE from 'three';

export const LIGHT_K = 520;          // candela per unit of a practical's intensity

export class Lighting {
  constructor(scene, renderer, quality) {
    this.scene = scene;
    this.hemi = new THREE.HemisphereLight('#3a4d70', '#4a5670', 0.34);  // sky above, moonlit snow below
    scene.add(this.hemi);
    // the moon: from behind the station side, high, a little from the left
    // a low raking moon from the right of the station view, so it skims across board and felt
    this.moonDir = new THREE.Vector3(-0.66, 0.66, -0.36).normalize();
    const moon = new THREE.DirectionalLight('#b9c8e6', 2.5);
    moon.castShadow = true;
    const ms = quality.low ? 1024 : 2048;
    moon.shadow.mapSize.set(ms, ms);
    const c = moon.shadow.camera;
    c.left = -150; c.right = 150; c.top = 150; c.bottom = -150; c.near = 10; c.far = 2200;
    moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.06; moon.shadow.radius = 7; moon.shadow.blurSamples = 14;
    scene.add(moon, moon.target);
    this.moon = moon;
    this.shadowTexel = 300 / ms;
    // the pool
    this.pool = [];
    const n = quality.low ? 5 : 8;
    for (let i = 0; i < n; i++) {
      const l = new THREE.PointLight('#ffcc7a', 0, 60, 2);
      if (i === 0 && !quality.low) {
        l.castShadow = true;
        l.shadow.mapSize.set(512, 512);
        l.shadow.camera.near = 0.5; l.shadow.camera.far = 90;
        l.shadow.autoUpdate = false;              // re-rendered every third frame (six faces each time)
        l.shadow.bias = -0.003; l.shadow.normalBias = 0.05; l.shadow.radius = 4; l.shadow.blurSamples = 8;
      }
      scene.add(l);
      this.pool.push({ light: l, cur: null, next: null, level: 0 });
    }
    this.practicals = new Set();
    this._v = new THREE.Vector3();
    scene.environment = studioEnvironment(renderer);
  }

  add(list) { for (const p of list) this.practicals.add(p); }
  remove(list) { for (const p of list) this.practicals.delete(p); }

  posOf(p, out) {
    if (p.obj) return out.copy(p.local).applyMatrix4(p.obj.matrixWorld);
    return out.copy(p.world);
  }

  update(focus, t, dt) {
    this.frame = (this.frame || 0) + 1;
    if (this.pool[0].light.castShadow) this.pool[0].light.shadow.needsUpdate = this.frame % 3 === 1;
    // the moon's shadow follows the action, snapped to its texel grid so edges don't crawl
    const m = this.moon, d = this.moonDir;
    const tgt = focus.clone();
    const s = this.shadowTexel;
    tgt.x = Math.round(tgt.x / s) * s; tgt.z = Math.round(tgt.z / s) * s; tgt.y = Math.round(tgt.y / s) * s;
    m.target.position.copy(tgt);
    m.position.copy(tgt).addScaledVector(d, 900);
    // practicals: score by importance and nearness to the focus
    const scored = [];
    for (const p of this.practicals) {
      if (p.enabled === false) continue;
      const pos = this.posOf(p, this._v), dd = pos.distanceTo(focus);
      if (dd > 520) continue;
      scored.push({ p, s: p.prio / (1 + (dd / 110) ** 2), sh: p.shadow ? 2.5 : 1 });
    }
    scored.sort((a, b) => b.s - a.s);
    const pool = this.pool;
    if (pool[0].light.castShadow && scored.length) {
      let best = scored[0];
      for (const c of scored) if (c.s * c.sh > best.s * best.sh) best = c;
      pool[0].next = best.p;
      scored.splice(scored.indexOf(best), 1);
    }
    const want = scored.slice(0, pool.length - (pool[0].light.castShadow ? 1 : 0)).map((c) => c.p);
    const slots = pool[0].light.castShadow ? pool.slice(1) : pool;
    const kept = new Set();
    for (const sl of slots) if (sl.cur && want.includes(sl.cur)) { sl.next = sl.cur; kept.add(sl.cur); } else sl.next = null;
    for (const p of want) {
      if (kept.has(p)) continue;
      const free = slots.find((sl) => sl.next === null);
      if (free) { free.next = p; kept.add(p); }
    }
    for (const sl of pool) {
      if (sl.next !== sl.cur) {
        sl.level -= dt * 4;
        if (sl.level <= 0) { sl.level = 0; sl.cur = sl.next; }
      } else if (sl.cur) sl.level = Math.min(1, sl.level + dt * 3);
      const l = sl.light, p = sl.cur;
      if (!p) { l.intensity = 0; continue; }
      this.posOf(p, l.position);
      l.color.set(p.color);
      l.distance = p.dist;
      const f = p.flicker ? 1 + p.flicker * (Math.sin(t * 13.1 + (p.phase ??= Math.random() * 9)) * 0.6 + Math.sin(t * 31.7 + p.phase * 2) * 0.4) : 1;
      l.intensity = p.intensity * LIGHT_K * sl.level * f;
    }
  }
}

// A dim studio for reflections: navy walls, one cool panel (the moon's side), a few warm ones
function studioEnvironment(renderer) {
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
  const pos = room.geometry.getAttribute('position'), col = [];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 50;
    const k = 0.5 + 0.5 * y;
    col.push(0.012 + 0.02 * k, 0.018 + 0.03 * k, 0.04 + 0.05 * k);
  }
  room.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  env.add(room);
  const panel = (color, k, x, y, z, w, h) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
  };
  panel('#9db5e8', 0.9, -16, 30, 36, 30, 18);
  panel('#ffb35a', 1.6, 30, 6, -20, 6, 6);
  panel('#ffb35a', 1.2, -34, 4, -18, 5, 5);
  panel('#ffcc7a', 1.0, 10, 2, 40, 8, 4);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(env, 0.02).texture;
  pm.dispose();
  return tex;
}
