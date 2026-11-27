// The spiral climb's wide shot: off the lake the picture dips, and in the dark we see the line from far
// off: the spiral peak with its S-track, the plain peak behind, the snow shed at the top. A tiny train
// (our own loco and coach) climbs the track round the two hairpins, puffing, smaller as it gets higher,
// and goes into the shed; then the picture comes back on the train crossing the high bridge.
// Drawn on its own canvas over the curtain (the stage waits); the pictures and the track's path come
// from theatre/pipeline/spiral.py.
export const SPIRAL_LEN = 9.5;                 // seconds the wide shot holds
const VW = 1600, VH = 900;                     // the shot's own frame

const ease = (k) => k * k * (3 - 2 * k);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class SpiralView {
  constructor(canvas, ui, images) {
    this.cv = canvas; this.g = canvas.getContext('2d');
    this.path = ui.path; this.size = ui.size;
    this.img = {};
    for (const k of ['spire', 'plain', 'shed', 'train']) { const im = new Image(); im.src = images[ui[k]]; this.img[k] = im; }
    // stars, scattered once
    let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    this.stars = Array.from({ length: 90 }, () => [rnd() * VW, rnd() * VH * 0.62, 0.6 + rnd() * 1.6, rnd() * 6]);
    this.puffs = [];
  }

  show(on) { this.cv.classList.toggle('on', on); if (!on) this.puffs = []; }

  // the moment t seconds into the shot
  draw(t) {
    const cv = this.cv, g = this.g, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    // cover the screen with the shot, centred on the peak, pushing in a little as it goes
    const push = 1 + 0.07 * ease(clamp(t / SPIRAL_LEN, 0, 1));
    const sc = Math.max(W / VW, H / VH) * push;
    g.setTransform(sc, 0, 0, sc, W / 2 - (VW / 2) * sc, H / 2 - (VH * 0.52) * sc);
    const sky = g.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, '#0b1230'); sky.addColorStop(0.7, '#25305e'); sky.addColorStop(1, '#3a4478');
    g.fillStyle = sky; g.fillRect(-VW, -VH, VW * 3, VH * 3);
    for (const [x, y, r, ph] of this.stars) {
      g.globalAlpha = 0.45 + 0.4 * Math.sin(t * 1.7 + ph);
      g.fillStyle = '#f4dc8e'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    const { spire, plain, shed, train } = this.img;
    if (!spire.complete || !spire.naturalWidth) return;
    // the plain peak behind, darker with the distance
    const ph = 600, pw = ph * plain.naturalWidth / plain.naturalHeight;
    g.globalAlpha = 0.78; g.drawImage(plain, 40, 860 - ph, pw, ph); g.globalAlpha = 1;
    // the spiral peak, and where its track runs on our frame
    const sh = 760, k = sh / this.size[1], sw = this.size[0] * k, sx = VW * 0.6 - sw / 2, sy = 870 - sh;
    g.save(); g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 18; g.shadowOffsetX = 8; g.shadowOffsetY = 10;
    g.drawImage(spire, sx, sy, sw, sh); g.restore();
    const P = this.path.map(([x, y]) => [sx + x * k, sy + y * k]);
    // the tiny train along it
    const u = ease(clamp((t - 0.9) / 6.8, 0, 1)), n = P.length - 1, f = u * n, i = Math.min(n - 1, Math.floor(f)), fr = f - i;
    const [x0, y0] = P[i], [x1, y1] = P[i + 1];
    const x = x0 + (x1 - x0) * fr, y = y0 + (y1 - y0) * fr, dx = x1 - x0, dy = y1 - y0;
    const left = dx < 0, ang = clamp(Math.atan2(dy, Math.abs(dx)), -0.5, 0.5);
    const th = 58 * (1 - 0.32 * u), tw = th * train.naturalWidth / train.naturalHeight;
    const fade = 1 - clamp((u - 0.93) / 0.07, 0, 1);              // (into the shed)
    if (train.naturalWidth && fade > 0) {
      g.save(); g.translate(x, y + 6); g.rotate(left ? -ang : ang); g.scale(left ? -1 : 1, 1);
      g.globalAlpha = fade; g.shadowColor = 'rgba(0,0,0,0.4)'; g.shadowBlur = 6; g.shadowOffsetY = 3;
      g.drawImage(train, -tw * 0.75, -th, tw, th);              // (the loco leads: it's the right end of the picture)
      g.restore();
      // steam from the chimney
      if ((this.nextPuff = (this.nextPuff ?? 0) - 1 / 30) <= 0 && u < 0.95 && u > 0) {
        this.nextPuff = 0.22;
        const cx = x + (left ? -1 : 1) * tw * 0.12, cy = y - th * 0.95;
        this.puffs.push({ x: cx, y: cy, r: th * 0.12, a: 0.9 });
      }
    }
    for (const p of this.puffs) { p.y -= 0.9; p.x += 0.25; p.r *= 1.012; p.a *= 0.975; g.globalAlpha = p.a; g.fillStyle = '#f2f0f6'; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill(); }
    this.puffs = this.puffs.filter((p) => p.a > 0.05);
    g.globalAlpha = 1;
    // the snow shed at the top of the track (in front: the train goes in)
    const [ex, ey] = P[n], shH = 92, shW = shH * shed.naturalWidth / shed.naturalHeight;
    if (shed.naturalWidth) g.drawImage(shed, ex - shW * 0.62, ey - shH * 0.86, shW, shH);
    // drifts across the foot of the shot
    g.fillStyle = '#e9ecf6';
    for (let j = 0; j < 9; j++) { g.beginPath(); g.ellipse(j * 200 - 40, 905 + 14 * Math.sin(j * 1.7), 170, 70, 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = 'rgba(120,130,180,0.25)';
    for (let j = 0; j < 9; j++) { g.beginPath(); g.ellipse(j * 200 + 60, 930 + 10 * Math.sin(j * 2.3), 150, 50, 0, 0, Math.PI * 2); g.fill(); }
  }
}
