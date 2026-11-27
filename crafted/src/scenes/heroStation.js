// The departure station, dressed with the authored models (assets/models/*.glb): the hall with its
// canopy and sign, hero paper pines around it, felt snow modules in the foreground of the opening
// shot. The procedural platform, lamps, benches and crates stay (P.station with hall: false).
// Coordinates are world cm; the station group origin is DEPART (see world.js).
import * as THREE from 'three';
import { instanceOf, hasAsset } from '../assets/loadAssets.js';

export const heroReady = () => hasAsset('station');

// [asset, dx from DEPART.x, z, yaw, scale]
const PINES = [
  // the platform card runs x -83..149, z 6..37 (P.station): these stand on the felt beyond it
  ['pine_hero_a', -27, 44, 0.4, 1.0],         // behind the platform, beside the loco
  ['pine_hero_b', -40, 48, 1.9, 0.9],
  ['pine_hero_a', 44, 42, 2.6, 1.15],         // beyond the hall's far end
  ['pine_hero_b', 58, 45, 0.8, 0.85],
  ['pine_hero_a', -44, -27, 1.2, 1.25],       // foreground right, framing the wide shot
  ['pine_hero_b', -72, -36, 3.1, 1.05],
];
// [dx, z, yaw, sink]: felt snow modules. The board sinks into the ground felt far enough that the
// felt's drooping edge goes under too, so only the draped hills show; one sits behind the loco (in
// focus in the opening shot), one low in the near corner.
const MODULES = [
  [-50, 50, Math.PI - 0.3, 2.4],
  [-29, -38, 0, 2.8],                         // its cotton banks fill the bottom of the opening shot; the tall hill stays below frame
];

function put(g, name, x, y, z, yaw = 0, s = 1) {
  const o = instanceOf(name);
  if (!o) return null;
  o.position.set(x, y, z);
  o.rotation.y = yaw;
  o.scale.setScalar(s);
  g.add(o);
  return o;
}

// g: the section group; base: the station origin's height; groundAt(x, z): felt height there
export function heroStation(g, depart, base, groundAt) {
  // the hall stands on the platform (2.2 cm of card), front to the line: the model faces +z, so turn it round
  put(g, 'station', depart.x + 10, base + 2.2, depart.z + 21, Math.PI);
  for (const [n, dx, z, yaw, s] of PINES) {
    const x = depart.x + dx;
    put(g, n, x, groundAt(x, z) - 0.3, z, yaw, s);
  }
  for (const [dx, z, yaw, sink] of MODULES) {
    const x = depart.x + dx;
    // sit it by the lowest ground under its corners (the felt dips toward the track), so no hem shows
    let lo = Infinity;
    for (const [ox, oz] of [[-30, -20], [30, -20], [-30, 20], [30, 20], [0, 0]]) lo = Math.min(lo, groundAt(x + ox, z + oz));
    put(g, 'felt_snow_module', x, Math.min(lo, groundAt(x, z)) - sink + 1.0, z, yaw);
  }
}
void THREE;

// An authored station hall on a procedural platform (P.station with hall: false), for any station
// whose group origin is `origin` (hall at +10 along the line, +21 back from it, as P.station builds)
export function authoredHall(g, name, origin, base) {
  return put(g, name, origin.x + 10, base + 2.2, origin.z + 21, Math.PI);
}
