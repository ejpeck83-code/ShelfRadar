// The authored asset library: GLB models built in Blender (crafted/assets/src/*.py). Each model's
// materials carry glTF extras {craft, color, ...}; they're rebuilt here from the game's craft
// material library so a model's felt, paper and paint match everything else in the world.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat, castsShadow, defineMat, hasMat } from '../craft/materials.js';
import { fuzzShell } from '../craft/kit.js';

export const NAMES = ['locomotive', 'tender', 'coach', 'station', 'station_np', 'pine_hero_a', 'pine_hero_b', 'pine_lod', 'felt_snow_module',
  'great_tree', 'cottage_a', 'cottage_b', 'cottage_c', 'townhouse_a', 'townhouse_b', 'people'];
export const HOUSES = { cottage: ['cottage_a', 'cottage_b', 'cottage_c'], city: ['townhouse_a', 'townhouse_b'] };
export const ASSETS = {};

const hex = (c) => '#' + new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace).getHexString();
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

function craftKey(m) {
  const u = m.userData || {};
  const c = u.color || [m.color.r, m.color.g, m.color.b];
  const h = hex(c);
  switch (u.craft) {
    case 'paper': return 'paper:' + h;
    case 'felt': return lum(c) > 0.6 ? 'snowfelt' : 'felt:' + h;
    case 'cotton': return 'cotton';
    case 'wood': return !u.painted ? 'wood:raw' : u.finish === 'gloss' ? 'gloss:' + h : 'wood:' + h;   // gloss: grain filled, enamel laid smooth
    case 'kraft': return 'card:raw';
    case 'paint': return 'enamel:' + h;
    case 'metal': return 'metal:' + h;
    case 'plastic': return 'plastic:' + h;
    case 'vellum': return 'vellum:#ffb35a';
    case 'bulb': return 'bulb:' + hex(u.glow && lum(u.glow) > 0 ? u.glow : c);
    case 'glass': return 'glass';
    case 'thread': return 'felt:' + h;
    case 'tape': return 'paper:#d6c494';
    case 'simple': return 'plastic:' + h;          // PVA glue blobs and the like: glossy
    default: return null;
  }
}

// Box-projected UVs in centimetres (the craft textures tile per cm of real material, see TILE).
// Each triangle takes the plane its face normal points at most. Vertices shared by triangles that
// chose different planes are split, so no triangle mixes two projections (that smears the texture).
function boxUV(geo, scale, keepUV = false) {
  const pos = geo.getAttribute('position');
  if (!pos) return geo;
  const idx = geo.index, nTri = (idx ? idx.count : pos.count) / 3;
  const corner = (k) => (idx ? idx.getX(k) : k);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const seen = new Map(), src = [], plane = [], index = [];
  for (let t = 0; t < nTri; t++) {
    const i0 = corner(3 * t), i1 = corner(3 * t + 1), i2 = corner(3 * t + 2);
    a.fromBufferAttribute(pos, i0).multiply(scale); b.fromBufferAttribute(pos, i1).multiply(scale); c.fromBufferAttribute(pos, i2).multiply(scale);
    b.sub(a); c.sub(a); b.cross(c);
    const ax = Math.abs(b.x), ay = Math.abs(b.y), az = Math.abs(b.z);
    const pl = ay >= ax && ay >= az ? 1 : ax >= az ? 0 : 2;
    for (const i of [i0, i1, i2]) {
      const key = i * 3 + pl;
      let ni = seen.get(key);
      if (ni === undefined) { ni = src.length; src.push(i); plane.push(pl); seen.set(key, ni); }
      index.push(ni);
    }
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) {
    if (!keepUV && name === 'uv') continue;
    const n = attr.itemSize, arr = new Float32Array(src.length * n);
    const get = [attr.getX, attr.getY, attr.getZ, attr.getW];   // these decode packed (normalized, strided) data
    for (let j = 0; j < src.length; j++) for (let k = 0; k < n; k++) arr[j * n + k] = get[k].call(attr, src[j]);
    out.setAttribute(name, new THREE.BufferAttribute(arr, n, false));
  }
  const uv = new Float32Array(src.length * 2);
  for (let j = 0; j < src.length; j++) {
    a.fromBufferAttribute(pos, src[j]).multiply(scale);
    const pl = plane[j];
    uv[j * 2] = pl === 0 ? a.z : a.x;
    uv[j * 2 + 1] = pl === 1 ? a.z : a.y;
  }
  // uv1: the cm box projection the craft library's tiling maps run on. uv: the model's own baked
  // atlas when it has one, else the box projection too
  out.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
  if (!keepUV) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(src.length > 65535 ? new THREE.Uint32BufferAttribute(index, 1) : new THREE.Uint16BufferAttribute(index, 1));
  for (const g of geo.groups) out.addGroup(g.start, g.count, g.materialIndex);
  geo.dispose();
  return out;
}

// An authored model with a baked atlas: the craft material (sheen, gloss, normal tooth, glow) with the
// model's own colour map on uv; the craft library's tiling maps move to uv1 (cm box projection).
const NOMAP = /^(bulb|vellum|glass|fuzz)/;
function bakedMat(asset, key, map) {
  const k = asset + '|' + key;
  if (hasMat(k)) return k;
  const m = mat(key).clone();
  m.map = map;
  m.color = new THREE.Color('#ffffff');
  for (const t of ['normalMap', 'roughnessMap', 'emissiveMap', 'metalnessMap', 'alphaMap']) {
    if (!m[t]) continue;
    m[t] = m[t].clone(); m[t].channel = 1; m[t].needsUpdate = true;
  }
  defineMat(k, m);
  return k;
}

// Parts the game moves or removes keep their own nodes; everything else is static.
const LIVE = /^(driver_|pilot_|trailing_|coupling_rod_|main_rod_|crosshead_|wheel_\d|observation$|gangway_rear$|fig_)/;

// Rebuild materials from the craft library, give every mesh cm UVs, then merge each model's static
// parts into one mesh per material: a model arrives as ~150 nodes, and every one of them would be a
// draw call in each shadow and AO pass too.
function prepare(root, asset) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map(), drop = [], live = [];
  const sc = new THREE.Vector3(), m = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (!(o.material.userData || {}).craft) { drop.push(o); return; }    // construction helpers (hidden formers)
    o.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
    const craft = craftKey(o.material) || 'paper:#888888';
    const atlas = o.material.map && !NOMAP.test(craft) ? o.material.map : null;
    o.geometry = boxUV(o.geometry, sc, !!atlas);
    const key = atlas ? bakedMat(asset, craft, atlas) : craft;
    let p = o, isLive = false;
    for (; p && p !== root; p = p.parent) if (LIVE.test(p.name)) { isLive = true; break; }
    if (isLive) { live.push([o, key]); return; }
    const g = new THREE.BufferGeometry();                // keep only what every part has
    for (const a of ['position', 'normal', 'uv', 'uv1']) g.setAttribute(a, o.geometry.getAttribute(a));
    g.setIndex(o.geometry.index);
    g.applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(g);
    drop.push(o);
  });
  for (const o of drop) o.parent.remove(o);
  const fuzz = (mesh) => {                               // the loose fibres standing off every cotton tuft
    const fg = fuzzShell(mesh.geometry, 0.22);
    fg.setAttribute('uv', fg.getAttribute('uv1'));       // the fibre texture tiles in cm
    const s = new THREE.Mesh(fg, mat('fuzz'));
    s.castShadow = false; s.receiveShadow = true;
    mesh.add(s);
  };
  for (const [key, list] of groups) {
    const g = mergeGeometries(list, false);
    for (const l of list) l.dispose();
    if (!g) continue;
    const mesh = new THREE.Mesh(g, mat(key));
    mesh.name = 'static:' + key;
    mesh.castShadow = castsShadow(key);
    mesh.receiveShadow = !key.startsWith('bulb');
    root.add(mesh);
    if (/(^|\|)cotton$/.test(key)) fuzz(mesh);
  }
  for (const [o, key] of live) {
    o.material = mat(key);
    o.castShadow = castsShadow(key);
    o.receiveShadow = !key.startsWith('bulb');
    if (/(^|\|)cotton$/.test(key)) fuzz(o);
  }
  return root;
}

// Each model ships twice beside the page: name.glb, and name.glb.js (the same bytes as base64 in a
// classic script). Pages opened from disk (file://) can't fetch() a local file but can load a script,
// so the script goes first; fetch is the fallback (dev server).
function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = () => res(); s.onerror = () => rej(new Error('no ' + src));
    document.head.appendChild(s);
  });
}
function b64ToBuffer(b64) {
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}
async function glbBytes(base, n) {
  const store = (window.__GLB = window.__GLB || {});
  if (!store[n]) { try { await loadScript(base + n + '.glb.js'); } catch (e) { /* dev: fetch below */ } }
  if (store[n]) { const b = b64ToBuffer(store[n]); delete store[n]; return b; }
  const r = await fetch(base + n + '.glb');
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.arrayBuffer();
}

// What the North Pole needs: loaded after the ride starts (it's minutes down the line)
export const LATER = ['station_np', 'great_tree', 'townhouse_a', 'townhouse_b'];
export const FIRST = NAMES.filter((n) => !LATER.includes(n));

export async function loadAssets(names = NAMES, base = 'assets/models/') {
  const loader = new GLTFLoader();
  await Promise.all(names.map(async (n) => {
    try {
      const g = await loader.parseAsync(await glbBytes(base, n), base);
      ASSETS[n] = prepare(g.scene, n);
    } catch (e) {
      console.warn('asset ' + n + ' did not load (procedural stand-in stays): ' + (e && e.message));
    }
  }));
  return ASSETS;
}

export const hasAsset = (name) => !!ASSETS[name];

// A placed copy. Geometry and materials are shared with the library copy, so the world must never
// dispose them when it clears a section (userData.shared).
export function instanceOf(name) {
  const a = ASSETS[name];
  if (!a) return null;
  const c = a.clone(true);
  c.traverse((o) => { if (o.isMesh) o.userData.shared = true; });
  return c;
}

// A model's merged static parts as a material-key -> geometry map (scaled copies), the form the
// world's instancing takes (kit.js instanced). For scatter: each placement is one instance.
export function geometriesOf(name, scale = 1) {
  const a = ASSETS[name];
  if (!a) return null;
  const out = new Map();
  for (const o of a.children) {
    if (!o.isMesh || !o.name.startsWith('static:')) continue;
    out.set(o.name.slice(7), o.geometry.clone().scale(scale, scale, scale));
    for (const f of o.children) if (f.isMesh) out.set('fuzz', f.geometry.clone().scale(scale, scale, scale));   // cotton's fibres
  }
  return out;
}

// One figure out of people.glb (fig_<name>), a placed copy at the origin
export function figureOf(name) {
  const a = ASSETS.people;
  const f = a && a.getObjectByName('fig_' + name);
  if (!f) return null;
  const c = f.clone(true);
  c.position.set(0, 0, 0);
  c.traverse((o) => { if (o.isMesh) o.userData.shared = true; });
  return c;
}
