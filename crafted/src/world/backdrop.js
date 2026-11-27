// The stage backdrop: a hand-painted night sky on a curved canvas, a paper moon, three rows of
// paper-cut mountains (real board, edges catching the moon), paper stars hanging on threads, and
// over the tundra, ribbons of tissue paper for the northern lights.
// Each layer follows the camera at its own rate, so the far ones drift less: gentle parallax.
import * as THREE from 'three';
import { Builder, T, cutPath, tape } from '../craft/kit.js';
import { textures } from '../craft/textures.js';
import { mat } from '../craft/materials.js';
import { mulberry32, fbm, smoothstep } from '../rng.js';

export class Backdrop {
  constructor(scene, moonDir) {
    this.scene = scene;
    const T0 = textures();
    // painted sky
    const sky = new THREE.Mesh(new THREE.CylinderGeometry(2900, 2900, 2600, 64, 1, true), new THREE.MeshBasicMaterial({ map: T0.sky, side: THREE.BackSide, fog: false, depthWrite: false }));
    T0.sky.repeat.set(3, 1);
    sky.position.y = 1000;
    sky.renderOrder = -10;
    this.sky = sky;
    scene.add(sky);
    // the moon: a cardstock disc, softly lit, with a glow brushed on the backdrop behind it
    // the painted moon hangs over the north side of the stage (the moonlight itself is a studio lamp)
    const md = new THREE.Vector3(-0.3, 0, 1).normalize();
    this.moonAt = md.clone().multiplyScalar(2500).setY(560);
    const rnd = mulberry32(77);
    const pts = [];
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, r = 120 * (0.985 + rnd() * 0.03); pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    const moonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#e4e6e2').multiplyScalar(0.95), map: mat('paper:#ffffff').map, fog: false });
    const moon = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 4, bevelEnabled: false }), moonMat);
    this.moon = moon;
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ map: T0.halo, color: '#7f95c4', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.halo = halo;
    scene.add(moon, halo);
    // stage flats: three rows of double-wall cardboard mountains along each side of the set, a few
    // metres out. Painted fronts, crumpled white paper snow caps with torn edges, panels joined
    // with masking tape, the fluted cut edge showing on every silhouette.
    this.rows = [];
    const rowDefs = [
      { z: 400, color: '#34466e', snow: '#eef2f6', hmin: 22, hmax: 70, f: 0.8, seed: 3 },
      { z: 505, color: '#4a5a8a', snow: '#e2e8f0', hmin: 40, hmax: 120, f: 0.87, seed: 4 },
      { z: 630, color: '#66719c', snow: '#d5dce8', hmin: 70, hmax: 190, f: 0.93, seed: 5 },
    ];
    for (const d of rowDefs) for (const side of [-1, 1]) {
      const g = new THREE.Group(), b = new Builder(), r2 = mulberry32(d.seed * 7 + (side > 0 ? 1 : 0));
      const PW = 240, N = 26;
      const m = T(0, -12, side * d.z, 0, side > 0 ? Math.PI : 0, 0);   // front face toward the line
      for (let i = 0; i < N; i++) {
        const x0 = (i - N / 2) * PW, prof = [];
        for (let k = 0; k <= 16; k++) {
          const x = x0 + (PW * k) / 16, u = x / 260 + d.seed * 3.3 + (side > 0 ? 40 : 0);
          prof.push([x, d.hmin + (d.hmax - d.hmin) * Math.min(1, Math.pow(fbm(u, d.seed, 3, d.seed * 7), 1.5) * 1.7)]);
        }
        b.card(cutPath([[x0, -30], [x0 + PW + 2, -30], [x0 + PW + 2, prof[16][1]], ...prof.slice().reverse()], r2, 0.5, 10), 4, 'board:' + d.color, m, { edge: 'edge:1.333' });
        // snow caps: torn crumpled paper glued over the peaks
        const top = Math.max(...prof.map((p) => p[1])), line = top - (top - d.hmin) * 0.42;
        let run = [];
        const flush = () => {
          if (run.length > 1) {
            const lower = run.map(([x, y]) => [x, Math.max(line - 6, y - 12 - r2() * 16)]).reverse();
            // torn cotton batting laid over the peaks (crumpled paper at this size read as low-poly facets)
            b.card(cutPath([...run.map(([x, y]) => [x, y + 0.6]), ...lower], r2, 1.6, 3), 0.35, 'cotton', m.clone().multiply(T(0, 0, 2.25)));
          }
          run = [];
        };
        for (const p of prof) { if (p[1] > line) run.push(p); else flush(); }
        flush();
        for (const ty of [8, 34, 62]) {                  // taped seam to the next panel
          if (ty < Math.min(prof[16][1], 120) - 6) tape(b, m.clone().multiply(T(x0 + PW + 1, ty + r2() * 6, 2.12, 0, 0, Math.PI / 2 + (r2() - 0.5) * 0.15)), 12, 3.2);
        }
      }
      g.add(b.build({ cast: false, wobble: 0 }));
      g.userData = { f: d.f };
      scene.add(g);
      this.rows.push(g);
    }
    // paper stars hanging on threads in front of the backdrop
    this.stars = [];
    const sr = mulberry32(9);
    const starGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 46; i++) {
      const a = sr() * Math.PI * 2, R = 300 + sr() * 420, y = 110 + sr() * 300, s = 10 + sr() * 14;
      const g = new THREE.Group();
      const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 1600, 3), mat('thread'));
      thread.position.y = s * 0.45 + 800;
      const st = new THREE.Mesh(starGeo, mat('star'));
      st.scale.set(s, s, 1);
      g.add(thread, st);
      g.position.set(Math.cos(a) * R, y, Math.sin(a) * R);
      g.userData = { a, R, y, ph: sr() * 9, spin: 0.2 + sr() * 0.3 };
      this.stars.push(g);
      scene.add(g);
    }
    // northern lights: long ribbons of tissue paper, lit from behind (only over the ice and tundra)
    this.aurora = new THREE.Group();
    const tissue = textures().vellum.map.clone();
    tissue.repeat.set(4, 1); tissue.needsUpdate = true;
    const cols = ['#58e0a0', '#46c8c0', '#8a7ae0'];
    for (let i = 0; i < 6; i++) {
      const g = new THREE.PlaneGeometry(2400, 260, 60, 2), p = g.getAttribute('position');
      const col = [];                                  // tissue thins out toward every edge
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k), y = p.getY(k), u = x / 2400 + 0.5, v = y / 260 + 0.5;
        col.push(1, 1, 1, Math.pow(Math.sin(Math.PI * u), 0.8) * (v > 0.75 ? 0 : v < 0.25 ? 0.35 : 1));
        p.setZ(k, Math.sin(x / 260 + i * 1.7) * 160 + Math.sin(x / 90 + i) * 30);
        p.setY(k, y + Math.sin(x / 340 + i * 2.1) * 60);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, color: cols[i % 3], alphaMap: tissue, map: tissue, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      // hung on three sides of the stage: north, south and ahead along the line
      const side = [[0, 1300, 0.2], [0, -1300, -0.2], [1400, 0, Math.PI / 2]][i % 3];
      m.position.set(side[0], 330 + (i >> 1) * 90 + (i % 3) * 30, side[1]);
      m.rotation.y = side[2] + (i > 2 ? 0.35 : 0);
      this.aurora.add(m);
    }
    scene.add(this.aurora);
  }

  update(cam, t, auroraAmt) {
    const cx = cam.position.x, cz = cam.position.z;
    this.sky.position.x = cx; this.sky.position.z = cz;
    this.moon.position.set(cx + this.moonAt.x, this.moonAt.y, cz + this.moonAt.z);
    this.moon.lookAt(cam.position.x, 200, cam.position.z);
    this.halo.position.copy(this.moon.position).addScaledVector(this.moonAt.clone().normalize(), 60);
    this.halo.lookAt(cam.position);
    for (const g of this.rows) g.position.x = cx * g.userData.f;
    for (const s of this.stars) {
      const u = s.userData;
      s.position.x = cx * 0.85 + Math.cos(u.a) * u.R;
      s.position.z = cz * 0.85 + Math.sin(u.a) * u.R;
      s.rotation.y = Math.sin(t * u.spin + u.ph) * 0.9;
      s.rotation.z = Math.sin(t * 0.7 + u.ph) * 0.02;
    }
    this.aurora.position.set(cx * 0.95, 0, cz * 0.95);
    this.aurora.children.forEach((m, i) => {
      m.material.opacity = auroraAmt * (i > 2 ? 0.3 : 0.5) * (0.85 + 0.15 * Math.sin(t * 0.4 + i * 2));
      m.material.map.offset.x = t * 0.004 * (i + 1);
      m.visible = auroraAmt > 0.01;
    });
  }
}

export { smoothstep };
