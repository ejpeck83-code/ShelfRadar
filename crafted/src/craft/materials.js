// The material library. Every surface in the diorama is one of these real craft materials, asked
// for by key: mat('felt:#dce6ea'), mat('card:#a94743'), mat('edge:0.4') ... The same key always
// gives the same material, so felt is the same felt everywhere.
//
//   card:raw | card:<paint>   corrugated cardboard face, raw kraft or brush-painted
//   edge:<thickness cm>       the cut edge of corrugated board (liners and flutes), always raw
//   felt:<colour> | snowfelt  felt (snowfelt has a few glitter glints)
//   paper:<colour>            construction paper / cardstock
//   cotton                    cotton batting (snow drifts, smoke, snow caps)
//   wood:raw | wood:<paint>   birch craft sticks and dowels, raw or painted (grain shows through)
//   metal:<colour>            bottle caps, foil, painted tin, wire
//   bulb:<colour>             a glowing bead bulb (blooms)
//   vellum:<colour>           lit tracing paper in a window
//   ice                       clear plastic sheet over blue paint
//   enamel:<colour>           hobby paint brushed on card (strokes show); gloss:<colour> laid smooth
//   glass                     a clear acetate lens (authored GLB models)
//   clay:<colour> | eye       the living characters (soft sculpted, not craft)
//   thread | twine            strings
import * as THREE from 'three';
import { textures } from './textures.js';

// How many cm of the real material one texture tile covers
export const TILE = { kraft: 16, paint: 16, flute: 8, felt: 9, paper: 22, cotton: 6, wood: 11, vellum: 5, ice: 150, print: 44, fuzz: 4 };

// The night palette (guidelines from the art direction)
export const PAL = {
  midnight: '#14233b', sky: '#101a30', winter: '#405979', lavender: '#67708f', snow: '#dce6ea',
  amber: '#f4bc65', lantern: '#ffcc7a', red: '#a94743', pine: '#41645d',
  cream: '#e6d8bc', brass: '#c9a45c', black: '#23252b', navy: '#25324d', green: '#3b5f52', mustard: '#c99a3c',
};

function rep(t, u, v = u) {
  const c = t.clone();
  c.repeat.set(1 / u, 1 / v);
  c.needsUpdate = true;
  return c;
}
const lighter = (c, k = 0.35) => new THREE.Color(c).lerp(new THREE.Color('#ffffff'), k);

const cache = new Map();
// a material made elsewhere (an authored model's baked look) under its own key, for mat(key)
export function defineMat(key, m) { m.name = key; cache.set(key, m); return m; }
export const hasMat = (key) => cache.has(key);
export function mat(key) {
  let m = cache.get(key);
  if (!m) { m = make(key); m.name = key; cache.set(key, m); }
  return m;
}

function make(key) {
  const T = textures();
  const [kind, arg] = key.split(':');
  switch (kind) {
    case 'card':
      if (arg === 'raw') return new THREE.MeshStandardMaterial({ map: rep(T.kraft.map, TILE.kraft), normalMap: rep(T.kraft.normal, TILE.kraft), normalScale: new THREE.Vector2(1, 1), roughness: 0.9 });
      return new THREE.MeshStandardMaterial({ color: arg, map: rep(T.paint.map, TILE.paint), normalMap: rep(T.paint.normal, TILE.paint), normalScale: new THREE.Vector2(1, 1), roughness: 0.78 });
    case 'edge': {
      // edge v runs 1 - z over the board's thickness (ExtrudeGeometry's side UVs): line the sheets up
      const th = parseFloat(arg), off = Math.ceil(1 / th) - 1 / th;
      const map = rep(T.flute.map, TILE.flute, th), nrm = rep(T.flute.normal, TILE.flute, th);
      map.offset.y = off; nrm.offset.y = off;
      return new THREE.MeshStandardMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.96 });
    }
    case 'felt':
      return new THREE.MeshPhysicalMaterial({ color: arg, map: rep(T.felt.map, TILE.felt), normalMap: rep(T.felt.normal, TILE.felt), normalScale: new THREE.Vector2(1.1, 1.1), roughness: 1, sheen: 1, sheenColor: lighter(arg, 0.45), sheenRoughness: 0.45 });
    case 'snowfelt':
      return new THREE.MeshPhysicalMaterial({ color: PAL.snow, map: rep(T.felt.map, TILE.felt), normalMap: rep(T.felt.normal, TILE.felt), normalScale: new THREE.Vector2(1.1, 1.1), roughness: 1, roughnessMap: rep(T.felt.glitter, TILE.felt * 0.6), sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.5 });
    case 'groundfelt': {                              // the felt sheets on the baseboard (tone per vertex)
      const m = make('snowfelt');
      m.vertexColors = true;
      return m;
    }
    case 'paper':
      return new THREE.MeshStandardMaterial({ color: arg, map: rep(T.paper.map, TILE.paper), normalMap: rep(T.paper.normal, TILE.paper), normalScale: new THREE.Vector2(1, 1), roughness: 0.88 });
    case 'cotton':
      return new THREE.MeshPhysicalMaterial({ color: '#eef2f5', map: rep(T.cotton.map, TILE.cotton), normalMap: rep(T.cotton.normal, TILE.cotton), normalScale: new THREE.Vector2(1.1, 1.1), roughness: 1, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.75, emissive: '#26324a', emissiveIntensity: 0.55, emissiveMap: rep(T.cotton.map, TILE.cotton) });
    case 'steam':                                     // pulled cotton for the smoke: a touch more glow
      return new THREE.MeshPhysicalMaterial({ color: '#e9eef3', map: rep(T.cotton.map, TILE.cotton), normalMap: rep(T.cotton.normal, TILE.cotton), normalScale: new THREE.Vector2(1.3, 1.3), roughness: 1, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.8, emissive: '#465470', emissiveIntensity: 0.8, emissiveMap: rep(T.cotton.map, TILE.cotton) });
    case 'wood':
      if (arg === 'raw') return new THREE.MeshStandardMaterial({ map: rep(T.wood.map, TILE.wood), normalMap: rep(T.wood.normal, TILE.wood), normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.78 });
      return new THREE.MeshStandardMaterial({ color: arg, map: rep(T.paint.map, TILE.paint), normalMap: rep(T.wood.normal, TILE.wood), normalScale: new THREE.Vector2(0.18, 0.18), roughness: 0.6 });   // paint fills most of the grain
    case 'board':                                     // a big painted flat (backdrop scenery): broad strokes
      return new THREE.MeshStandardMaterial({ color: arg, map: rep(T.paint.map, 48, 48), normalMap: rep(T.paint.normal, 48, 48), normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.86 });
    case 'fuzz':                                      // the loose fibres around cotton: a dithered halo
      return new THREE.MeshPhysicalMaterial({ color: '#f1f4f7', map: rep(T.cotton.fuzz, TILE.fuzz), alphaHash: true, roughness: 1, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.8, emissive: '#2e3a52', emissiveIntensity: 0.5 });
    case 'tape':                                      // masking tape
      return new THREE.MeshStandardMaterial({ map: T.tape.map, alphaTest: 0.4, roughness: 0.72, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    case 'print':                                     // printed shipping-box board
      return new THREE.MeshStandardMaterial({ map: rep(T.printed.map, TILE.print), normalMap: rep(T.printed.normal, TILE.kraft), roughness: 0.9 });
    case 'stain':                                     // wood stain: the grain shows through the colour
      return new THREE.MeshStandardMaterial({ color: arg, map: rep(T.wood.map, TILE.wood), normalMap: rep(T.wood.normal, TILE.wood), normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.8 });
    case 'metal':
      return new THREE.MeshStandardMaterial({ color: arg, metalness: 0.85, roughness: 0.36, normalMap: rep(T.paint.normal, TILE.paint), normalScale: new THREE.Vector2(0.25, 0.25) });
    case 'bulb':
      return new THREE.MeshStandardMaterial({ color: '#fff6e8', emissive: arg, emissiveIntensity: 9, roughness: 0.3 });
    case 'vellum':
      return new THREE.MeshStandardMaterial({ color: '#2c2218', emissive: arg, emissiveMap: rep(T.vellum.map, TILE.vellum), emissiveIntensity: 2.4, roughness: 1 });
    case 'ice':
      return new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: rep(T.ice.map, TILE.ice), roughnessMap: rep(T.ice.rough, TILE.ice), roughness: 1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.84, envMapIntensity: 0.22 });
    case 'enamel':                                    // hobby enamel brushed on card or wood: glossy, strokes show
      return new THREE.MeshPhysicalMaterial({ color: arg, map: rep(T.paint.map, TILE.paint), normalMap: rep(T.paint.normal, TILE.paint), normalScale: new THREE.Vector2(0.22, 0.22), roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.3 });
    case 'gloss':                                     // enamel laid smooth on a turned or sanded part (the loco)
      return new THREE.MeshPhysicalMaterial({ color: arg, normalMap: rep(T.paint.normal, TILE.paint * 3), normalScale: new THREE.Vector2(0.08, 0.08), roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.22 });
    case 'glass':                                     // a clear acetate lens
      return new THREE.MeshPhysicalMaterial({ color: '#dfeaf0', roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.28, depthWrite: false });
    case 'plastic':                                   // buttons and other small plastic finds
      return new THREE.MeshPhysicalMaterial({ color: arg, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 });
    case 'clay':
      return new THREE.MeshPhysicalMaterial({ color: arg, roughness: 0.5, sheen: 0.35, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.6, clearcoat: 0.18, clearcoatRoughness: 0.45 });
    case 'eye':
      return new THREE.MeshPhysicalMaterial({ color: '#141418', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
    case 'thread':
      return new THREE.MeshStandardMaterial({ color: '#d8d0c0', roughness: 1 });
    case 'twine':
      return new THREE.MeshStandardMaterial({ color: '#9c7f55', roughness: 1, map: rep(T.paper.map, 2) });
    case 'shadow':
      return new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: T.blob, transparent: true, opacity: parseFloat(arg || '0.5'), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    case 'flake': {
      const m = new THREE.MeshStandardMaterial({ color: '#f2f6f8', map: T.snowflakes, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
      return m;
    }
    case 'star':
      return new THREE.MeshStandardMaterial({ color: '#ffffff', map: T.star, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 });
    default:
      throw new Error('unknown material ' + key);
  }
}

// Materials that should never cast shadows (glows, shadows themselves)
export function castsShadow(key) {
  return !(key.startsWith('bulb') || key.startsWith('vellum') || key.startsWith('shadow') || key === 'ice' || key === 'fuzz' || key === 'tape' || key === 'glass');
}
