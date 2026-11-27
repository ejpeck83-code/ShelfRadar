// Steam and snow, the craft way: the loco's smoke is pulled cotton (lumpy tufts that swell and
// tear apart as they rise); the snowfall is tiny cut-paper snowflakes drifting at every depth.
import * as THREE from 'three';
import { lumpyGeo, fuzzShell } from '../craft/kit.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat } from '../craft/materials.js';
import { mulberry32 } from '../rng.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

export class Steam {
  constructor(scene, max = 110) {
    this.max = max;
    const parts = [[0, 0, 0, 1], [0.7, 0.25, 0.3, 0.7], [-0.55, 0.35, -0.4, 0.75], [0.1, 0.7, -0.2, 0.6], [-0.2, -0.3, 0.6, 0.55]].map(([x, y, z, r], i) => {
      const g = lumpyGeo(r, 2, 3 + i * 7, 0.32, 0.85, 1.5); g.translate(x, y, z); return g;
    });
    const geo = mergeGeometries(parts);
    this.mesh = new THREE.InstancedMesh(geo, mat('steam'), max);
    this.fuzz = new THREE.InstancedMesh(fuzzShell(geo, 0.22), mat('fuzz'), max);      // torn fibres round each tuft
    this.fuzz.frustumCulled = false; this.fuzz.count = 0;
    scene.add(this.fuzz);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.puffs = [];
    this.rnd = mulberry32(5);
  }
  emit(pos, vel, size, life) {
    if (this.puffs.length >= this.max) this.puffs.shift();
    const r = this.rnd;
    this.puffs.push({ p: pos.clone(), v: vel.clone(), s: size, age: 0, life, rot: new THREE.Euler(r() * 6, r() * 6, r() * 6), spin: (r() - 0.5) * 0.6, sq: 0.75 + r() * 0.3 });
  }
  // fill the air with the trail the train would have left (for still pictures)
  prewarm(chimney, fwd, speed, moving) {
    for (let k = 28; k > 0; k--) {
      const age = k * (moving ? 0.11 : 0.35);
      const p = chimney.clone().addScaledVector(fwd, -speed * age).add(new THREE.Vector3((this.rnd() - 0.5) * age * 1.6, age * (moving ? 6 : 2.6), (this.rnd() - 0.5) * age * 1.6));
      this.emit(p, new THREE.Vector3(0, moving ? 2 : 1, 0), moving ? 1.1 : 0.85, moving ? 3.2 : 4.4);
      this.puffs[this.puffs.length - 1].age = Math.min(age, (moving ? 3.2 : 4.4) - 0.2);
    }
  }
  update(dt) {
    let n = 0;
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const f = this.puffs[i];
      f.age += dt;
      if (f.age >= f.life) { this.puffs.splice(i, 1); continue; }
      f.p.addScaledVector(f.v, dt);
      f.v.multiplyScalar(Math.exp(-dt * 0.9));
      f.v.y += dt * 1.0;                                 // warm steam keeps rising a little
      f.v.x += Math.sin(f.age * 1.3 + f.spin * 9) * dt * 1.2; f.v.z += Math.cos(f.age * 1.1 + f.spin * 7) * dt * 1.2;
      f.rot.y += f.spin * dt; f.rot.x += f.spin * 0.5 * dt;
      const u = f.age / f.life;
      const grow = f.s * (0.45 + 2.3 * Math.sqrt(u)) * (u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1);   // swells, then pulls apart
      _q.setFromEuler(f.rot);
      _s.set(grow, grow * f.sq, grow);
      _m.compose(f.p, _q, _s);
      this.fuzz.setMatrixAt(n, _m);
      this.mesh.setMatrixAt(n++, _m);
    }
    this.mesh.count = n; this.fuzz.count = n;
    this.mesh.instanceMatrix.needsUpdate = true; this.fuzz.instanceMatrix.needsUpdate = true;
  }
}

// Cut-paper snowflakes in a box around the camera, wrapping as it moves
export class Snow {
  constructor(scene, count = 700) {
    this.meshes = [];
    this.flakes = [];
    const rnd = mulberry32(17);
    const per = Math.ceil(count / 4);
    for (let k = 0; k < 4; k++) {
      const g = new THREE.PlaneGeometry(1, 1), uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + (k % 2)) / 2, (uv.getY(i) + (1 - ((k / 2) | 0))) / 2);
      const m = new THREE.InstancedMesh(g, mat('flake'), per);
      m.frustumCulled = false;
      m.castShadow = false;
      m.receiveShadow = true;
      scene.add(m);
      this.meshes.push(m);
      for (let i = 0; i < per; i++) {
        this.flakes.push({ k, i, p: new THREE.Vector3(rnd(), rnd(), rnd()), s: 0.45 + rnd() * 0.5, fall: 2.2 + rnd() * 2.2, ph: rnd() * 9, rot: new THREE.Euler(rnd() * 6, rnd() * 6, 0), spin: (rnd() - 0.5) * 1.6 });
      }
    }
    this.box = new THREE.Vector3(320, 140, 320);
  }
  update(dt, t, cam, amount = 1) {
    const B = this.box, c = cam.position;
    for (const f of this.flakes) {
      f.p.y -= (f.fall * dt) / B.y;
      f.p.x += (Math.sin(t * 0.7 + f.ph) * 0.9 * dt) / B.x;
      f.p.z += (Math.cos(t * 0.5 + f.ph) * 0.9 * dt) / B.z;
      f.rot.x += f.spin * dt; f.rot.y += f.spin * 0.7 * dt;
      // wrap into the box around the camera (x, z) and a band above the ground (y)
      const wx = c.x + ((((f.p.x * B.x - c.x) % B.x) + B.x) % B.x) - B.x / 2;
      const wz = c.z + ((((f.p.z * B.z - c.z) % B.z) + B.z) % B.z) - B.z / 2;
      const wy = c.y - 40 + ((((f.p.y * B.y) % B.y) + B.y) % B.y);
      _p.set(wx, wy, wz);
      _q.setFromEuler(f.rot);
      const s = f.s * (f.i < this.meshes[f.k].count * amount + 1 ? 1 : 0);
      _s.set(s, s, s);
      _m.compose(_p, _q, _s);
      this.meshes[f.k].setMatrixAt(f.i, _m);
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }
}
