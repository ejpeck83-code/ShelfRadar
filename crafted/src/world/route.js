// The route, ported from the ESP32 sketch: same keyframes, same story. x is the distance along the
// journey (the sketch's r, cells), now centimetres of diorama. y = rail height, z = sideways.
import { mulberry32, smoothstep, clamp } from '../rng.js';

export const R = { START: 60, CLIMB: 1650, CREST: 2700, EDGE: 2730, BOTTOM: 2955, ICE_END: 3700, TUNDRA: 3720, CITY: 4720, STOP: 5020 };
export const YS = 0.6;                      // cm of height per unit of the sketch's grade
export const CREEKS = [880, 1250];          // frozen creeks the forest line crosses on trestles
export const TRESTLE_HALF = 46;

const GRADE = [
  [-2000, 50, 0], [300, 50, 0], [900, 56, 0.012], [1550, 62, 0], [1650, 64, 0.04],
  [2660, 222, 0.13], [R.CREST, 228, 0], [R.EDGE, 228, 0], [2900, 48, -0.9], [2960, 40, 0],
  [R.ICE_END, 40, 0], [3840, 50, 0.05], [4040, 54, 0], [9000, 54, 0],
];
const AMP = [
  [-2000, 0], [250, 0], [600, 22], [1500, 24], [1700, 30], [2560, 30], [2680, 0],
  [3720, 0], [3900, 12], [4500, 12], [4650, 0], [9000, 0],
];

export const journey = { seed: 1, ph1: 0, ph2: 0, skidPh: 0 };
export function setJourney(seed) {
  const rnd = mulberry32(seed * 7919 + 13);
  journey.seed = seed;
  journey.ph1 = rnd() * 6.283; journey.ph2 = rnd() * 6.283; journey.skidPh = rnd() * 6.283;
}

export function gradeAt(r) {
  if (r <= GRADE[0][0]) return GRADE[0][1];
  for (let i = 0; i < GRADE.length - 1; i++) {
    const a = GRADE[i], b = GRADE[i + 1];
    if (r > b[0]) continue;
    const dx = b[0] - a[0], t = (r - a[0]) / dx, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * a[2] * dx + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * b[2] * dx;
  }
  return GRADE[GRADE.length - 1][1];
}

function ampAt(r) {
  for (let i = 0; i < AMP.length - 1; i++) {
    if (r > AMP[i + 1][0]) continue;
    if (r <= AMP[i][0]) return AMP[i][1];
    const t = smoothstep(AMP[i][0], AMP[i + 1][0], r);
    return AMP[i][1] + (AMP[i + 1][1] - AMP[i][1]) * t;
  }
  return 0;
}

// Sideways position of the line
export function lateralAt(r) {
  const a = ampAt(r);
  if (a === 0) return 0;
  return a * (0.65 * Math.sin(r * 0.019 + journey.ph1) + 0.35 * Math.sin(r * 0.0335 + journey.ph2));
}

// On the ice the loco loses the rails and slides from side to side, finding them again at the end
export function skidAt(r) {
  const a = R.BOTTOM + 12, b = R.ICE_END - 14;
  if (r <= a || r >= b) return 0;
  const u = (r - a) / (b - a), env = Math.sin(u * Math.PI);
  return 30 * env * env * Math.sin(u * 2.5 * Math.PI * 2 + journey.skidPh);
}

export const railTop = (r) => (gradeAt(r) - 50) * YS;
export const LAKE_Y = (40 - 50) * YS;       // the ice sheet's top

// Where the rails really are: under the ice sheet across the lake (they come up out of it after)
export function trackSink(r) {
  return -1.4 * smoothstep(R.BOTTOM - 30, R.BOTTOM + 2, r) * (1 - smoothstep(R.ICE_END - 6, R.ICE_END + 26, r));
}
export const trackY = (r) => railTop(r) + trackSink(r);

export const ACTS = ['station', 'forest', 'climb', 'crest', 'plunge', 'ice', 'tundra', 'city'];
export function actAt(r) {
  if (r < 120) return 'station';
  if (r < R.CLIMB) return 'forest';
  if (r < R.CREST - 10) return 'climb';
  if (r < R.EDGE) return 'crest';
  if (r < R.BOTTOM) return 'plunge';
  if (r < R.TUNDRA) return 'ice';
  if (r < R.CITY) return 'tundra';
  return 'city';
}

// Landscape bands along the journey (for terrain and scenery)
export function landAt(x) {
  if (x < 330) return 'town';
  if (x < 1560) return 'forest';
  if (x < 2945) return 'mountain';
  if (x < 3725) return 'lake';
  if (x < 4720) return 'tundra';
  return 'city';
}

export function inTrestle(x) {
  for (const c of CREEKS) if (Math.abs(x - c) < TRESTLE_HALF) return c;
  return 0;
}

export { clamp };
