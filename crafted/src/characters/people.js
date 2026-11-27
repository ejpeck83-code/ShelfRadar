// The living characters. The world is made of craft materials; the people in it are alive:
// soft sculpted shapes with a satin finish, simple expressive faces, rounded proportions.
// The conductor (with a real lantern), passengers who hurry aboard, and elves at the North Pole.
import * as THREE from 'three';
import { mat } from '../craft/materials.js';
import { cylGeo, sphereGeo, latheGeo, boxGeo } from '../craft/kit.js';
import { figureOf } from '../assets/loadAssets.js';

const SKIN = ['#f1c9a8', '#d9a582', '#a8704e', '#f4d2b8'];

function mesh(g, key, parent, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) {
  const m = new THREE.Mesh(g, mat(key));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = !key.startsWith('bulb'); m.receiveShadow = true;
  parent.add(m);
  return m;
}

// A face: glossy eyes with a catch-light, rosy cheeks, a nose, a little smile
function face(head, r, skin) {
  for (const s of [-1, 1]) {
    mesh(sphereGeo(r * 0.16, 12, 8), 'eye', head, r * 0.36 * s, r * 0.12, r * 0.86, 0.8, 1.15, 0.6);
    mesh(sphereGeo(r * 0.05, 6, 4), 'clay:#ffffff', head, r * 0.36 * s + r * 0.05, r * 0.2, r * 0.95);
    mesh(sphereGeo(r * 0.17, 10, 6), 'clay:#e88a86', head, r * 0.6 * s, -r * 0.2, r * 0.72, 1, 0.6, 0.4);
  }
  mesh(sphereGeo(r * 0.2, 10, 8), 'clay:' + new THREE.Color(skin).multiplyScalar(0.92).getStyle(), head, 0, -r * 0.08, r * 1.0);
  const smile = new THREE.TorusGeometry(r * 0.22, r * 0.045, 6, 12, Math.PI * 0.8);
  const sm = mesh(smile, 'clay:#7a3a34', head, 0, -r * 0.3, r * 0.9);
  sm.rotation.z = Math.PI + Math.PI * 0.1;
}

// a body: a rounded coat (lathe), two arms (pivot at the shoulder), a round head
function person({ h = 8, coat = '#26324d', skin = SKIN[0], hat = null, scarf = null }) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const k = h / 8;
  for (const s of [-1, 1]) mesh(cylGeo(0.42 * k, 0.48 * k, 1.6 * k, 10), 'clay:#2a2a30', body, s * 0.6 * k, 0.8 * k, 0);
  mesh(latheGeo([[0.01, 1.3], [1.75, 1.4], [1.9, 2.4], [1.7, 3.8], [1.3, 5.0], [0.7, 5.5], [0.01, 5.6]].map(([r, y]) => [r * k, y * k]), 20), 'clay:' + coat, body);
  for (let i = 0; i < 3; i++) mesh(sphereGeo(0.16 * k, 8, 6), 'metal:#d3b46a', body, 0, (2.6 + i * 0.85) * k, 1.72 * k - i * 0.12 * k);
  if (scarf) mesh(new THREE.TorusGeometry(0.95 * k, 0.34 * k, 8, 16), 'felt:' + scarf, body, 0, 5.35 * k, 0).rotation.x = Math.PI / 2;
  const head = new THREE.Group();
  head.position.y = 6.75 * k;
  body.add(head);
  const hr = 1.45 * k;
  mesh(sphereGeo(hr, 20, 14), 'clay:' + skin, head);
  face(head, hr, skin);
  if (hat === 'cap') {
    mesh(cylGeo(hr * 0.95, hr * 1.02, hr * 0.7, 18), 'clay:#1f2a42', head, 0, hr * 0.75, 0);
    mesh(cylGeo(hr * 0.75, hr * 0.75, 0.12 * k, 18), 'clay:#141c2e', head, 0, hr * 0.42, hr * 0.5, 1, 1, 0.75);
    mesh(sphereGeo(0.22 * k, 8, 6), 'metal:#d3b46a', head, 0, hr * 0.8, hr * 0.97);
  } else if (hat) {                                  // a knitted beanie with a pom-pom (felt)
    mesh(sphereGeo(hr * 1.05, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), 'felt:' + hat, head, 0, hr * 0.2, 0);
    mesh(sphereGeo(hr * 0.33, 10, 8), 'felt:#f2efe8', head, 0, hr * 1.3, 0);
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 1.55 * k, 4.7 * k, 0);
    body.add(pivot);
    const arm = mesh(cylGeo(0.36 * k, 0.42 * k, 2.6 * k, 10), 'clay:' + coat, pivot, s * 0.2 * k, -1.2 * k, 0);
    arm.rotation.z = s * 0.18;
    mesh(sphereGeo(0.42 * k, 10, 8), 'clay:' + skin, pivot, s * 0.45 * k, -2.55 * k, 0);
    arms.push(pivot);
  }
  return { root, body, head, arms, k };
}

// An authored peg-doll figure (assets/models/people.glb, built 8 cm tall) at height h, with the
// same handles the procedural person gives: root (placed by the game), body, head, arm pivots
function fromModel(model, h) {
  const fig = figureOf(model);
  if (!fig) return null;
  const root = new THREE.Group(), k = h / 8;
  fig.scale.setScalar(k);
  root.add(fig);
  const get = (n) => fig.getObjectByName(model + n);
  return { root, body: get('_body'), head: get('_head'), arms: [get('_arm_0'), get('_arm_1')], k, lantern: get('_lantern'), model: true };
}

export class People {
  constructor(scene, lighting) {
    this.scene = scene;
    this.lighting = lighting;
    this.list = [];
  }

  clear() {
    for (const p of this.list) { this.scene.remove(p.root); if (p.light) this.lighting.remove([p.light]); }
    this.list = [];
  }

  // the departure platform: the conductor by the loco with a lantern, passengers waiting
  station(x0, y0, z0) {
    let c = fromModel('conductor', 8.6), lantern;
    if (c) lantern = c.lantern;
    else {
      c = person({ h: 8.6, coat: '#22304d', skin: SKIN[0], hat: 'cap' });
      mesh(sphereGeo(0.85, 12, 8), 'clay:#f2f0ea', c.head, -0.5, -0.55, 1.2, 0.9, 0.45, 0.6);           // moustache
      mesh(sphereGeo(0.85, 12, 8), 'clay:#f2f0ea', c.head, 0.5, -0.55, 1.2, 0.9, 0.45, 0.6);
      lantern = new THREE.Group();
      mesh(boxGeo(1.1, 1.4, 1.1), 'metal:#3b3f48', lantern, 0, 0, 0, 1, 1, 1).material.wireframe = false;
      mesh(sphereGeo(0.42, 10, 8), 'bulb:#ffcf80', lantern, 0, 0, 0);
      mesh(cylGeo(0.06, 0.06, 1.2, 4), 'metal:#3b3f48', lantern, 0, 1.2, 0);
      lantern.position.set(0.6, -3.0, 0.4);
      c.arms[1].add(lantern);
    }
    c.root.position.set(x0 + 77, y0, z0 + 3.2);
    c.root.rotation.y = Math.PI - 0.35;                // facing the line, turned toward the loco
    this.scene.add(c.root);
    const light = { obj: lantern, local: new THREE.Vector3(0, 0, 0), color: '#ffc46e', intensity: 0.75, dist: 60, prio: 2.4, flicker: 0.06 };
    this.lighting.add([light]);
    this.list.push({ ...c, role: 'conductor', light, home: c.root.position.clone() });
    const pax = [
      { coat: '#a94743', hat: '#e9e1d2', h: 5.6, skin: SKIN[1], dx: 86, dz: 6, model: 'pax_a' },
      { coat: '#c99a3c', hat: '#41645d', h: 5.2, skin: SKIN[3], dx: 90.5, dz: 8, model: 'pax_b' },
      { coat: '#3b5f52', scarf: '#a94743', h: 8.2, skin: SKIN[2], dx: 95, dz: 10, model: 'pax_c' },
    ];
    for (const d of pax) {
      const p = fromModel(d.model, d.h) || person(d);
      p.root.position.set(x0 + d.dx, y0, z0 + d.dz);
      p.root.rotation.y = Math.PI + 0.25;
      this.scene.add(p.root);
      this.list.push({ ...p, role: 'passenger', home: p.root.position.clone(), ph: d.dx });
    }
  }

  // elves waving on the North Pole platform
  northPole(x0, y0, z0) {
    const cols = ['#3b6a4a', '#a94743', '#2f5a6a', '#3b6a4a'];
    for (let i = 0; i < 4; i++) {
      let e = fromModel('elf_' + i, 5.4);
      if (!e) {
        e = person({ h: 5.4, coat: cols[i], skin: SKIN[i % 4], hat: i % 2 ? '#a94743' : '#3b6a4a', scarf: '#efe3c8' });
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.9 * e.k, 3.4 * e.k, 12), mat('felt:' + (i % 2 ? '#a94743' : '#3b6a4a')));
        tip.position.set(0, 2.2 * e.k, -0.3); tip.rotation.x = -0.45; tip.castShadow = true;
        e.head.add(tip);
      }
      e.root.position.set(x0 + i * 9, y0, z0 + 8 + (i % 2) * 4);
      e.root.rotation.y = Math.PI + (i - 1.5) * 0.15;
      this.scene.add(e.root);
      this.list.push({ ...e, role: 'elf', home: e.root.position.clone(), ph: i * 1.3 });
    }
  }

  // state: 'title' (waiting), 'boarding' (u: 0..1 through it), 'gone', 'arrived'; trainPos: loco x
  update(t, dt, state, u = 0, doorX = 0) {
    for (const p of this.list) {
      const breathe = 1 + Math.sin(t * 2.2 + (p.ph || 0)) * 0.012;
      p.body.scale.set(1, breathe, 1);
      if (p.role === 'conductor') {
        const wave = state === 'boarding' ? Math.min(1, u * 3) : 0;
        p.arms[1].rotation.z = 0.35 + Math.sin(t * 1.7) * 0.12 + wave * (1.9 + Math.sin(t * 7) * 0.25);
        p.arms[0].rotation.z = -0.15 + Math.sin(t * 1.3) * 0.05;
        p.head.rotation.y = Math.sin(t * 0.5) * 0.35 + (state === 'boarding' ? 0.5 : 0);
        p.head.rotation.z = Math.sin(t * 0.9) * 0.05;
        p.root.visible = state !== 'gone';
      } else if (p.role === 'passenger') {
        const hop = Math.abs(Math.sin(t * 5 + p.ph)) * 0.5 * p.k;
        if (state === 'title') {
          p.root.position.copy(p.home); p.root.position.y += hop * 0.6; p.root.visible = true;
          p.root.scale.setScalar(1);
          p.arms[0].rotation.z = -0.2 + Math.sin(t * 3 + p.ph) * 0.3;
          p.head.rotation.y = Math.sin(t * 0.8 + p.ph) * 0.4;
        } else if (state === 'boarding') {
          const k = Math.min(1, u * 1.5);
          p.root.position.lerpVectors(p.home, new THREE.Vector3(doorX - (p.ph - 86) * 0.4, p.home.y, p.home.z + 1), k);
          p.root.position.y += Math.abs(Math.sin(t * 9 + p.ph)) * 0.6;
          p.root.rotation.y = Math.PI + 0.25 - Math.min(1, k * 4) * 1.75;
          const vanish = Math.max(0, (u - 0.6) / 0.3);
          p.root.scale.setScalar(Math.max(0.001, 1 - vanish));
          p.root.visible = vanish < 1;
        } else p.root.visible = false;
      } else if (p.role === 'elf') {
        const happy = state === 'arrived' ? 1 : 0.35;
        p.arms[1].rotation.z = 0.4 + happy * (1.6 + Math.sin(t * 6 + p.ph) * 0.4);
        p.arms[0].rotation.z = -0.3 - happy * 0.3 * Math.sin(t * 4 + p.ph);
        p.root.position.y = p.home.y + Math.abs(Math.sin(t * 4 + p.ph)) * 0.6 * happy;
      }
    }
  }
}
