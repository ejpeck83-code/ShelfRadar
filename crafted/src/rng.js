// Seeded randomness and noise. Everything in the world is placed from these, so a seed gives the
// same diorama every time.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, y, s = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const fade = (t) => t * t * (3 - 2 * t);

// Smooth value noise, 0..1
export function vnoise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), u = fade(x - xi), v = fade(y - yi);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, y, oct = 4, s = 0) {
  let f = 0, amp = 0.5, n = 0;
  for (let i = 0; i < oct; i++) {
    f += amp * vnoise(x, y, s + i * 17);
    n += amp; x *= 2.03; y *= 2.03; amp *= 0.5;
  }
  return f / n;
}

// Periodic value noise (for textures that tile): period px, py lattice cells
export function tnoise(x, y, px, py, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), u = fade(x - xi), v = fade(y - yi);
  const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
  const a = hash2(x0, y0, s), b = hash2(x1, y0, s), c = hash2(x0, y1, s), d = hash2(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Periodic fbm over a texture: u, v in 0..1, base periods bx, by (cells across the texture)
export function tfbm(u, v, bx, by, oct = 4, s = 0) {
  let f = 0, amp = 0.5, n = 0, px = bx, py = by;
  for (let i = 0; i < oct; i++) {
    f += amp * tnoise(u * px, v * py, px, py, s + i * 31);
    n += amp; amp *= 0.5; px *= 2; py *= 2;
  }
  return f / n;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
