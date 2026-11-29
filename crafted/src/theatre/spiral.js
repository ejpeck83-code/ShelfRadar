// The spiral climb's wide shot: once the northern lights are down, the picture dips and we see the line
// from far off: a snowy peak with a ledge that winds round it twice, up to a snow shed near the top. A
// tiny train (our own loco and coach) rolls in along the foot of the mountain from off the edge of the
// shot, starts up the ledge, goes round the side and behind the peak (hidden), comes back across the
// face higher up, smaller, round again, and into the shed; then the picture comes back on the train
// crossing the high bridge. The shot starts wide, comes in on the train and rises with it as it climbs,
// and opens out again as it reaches the shed.
//   The ledge and the train share one path, worked out here from the peak's own outline (each height:
// its left and right edge, theatre/pipeline/spiral.py): a helix round the mountain, seen from the
// front, the near half of each turn a little lower than the far half. Drawn on its own canvas over the
// curtain (the stage waits).
export const SPIRAL_LEN = 11;                  // seconds the wide shot holds
const VW = 1600, VH = 900;                     // the shot's own frame
const MH = 760, BASE = 872;                    // the peak's height and foot in the shot
const TH0 = -1.25, TURNS = 2.2;                // where the climb starts (front left) and how far round it goes
const ENTER = [0.3, 2.1], CLIMB = [2.1, 9.6];   // seconds: rolling in along the foot, climbing

const ease = (k) => k * k * (3 - 2 * k);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class SpiralView {
  constructor(canvas, ui, images) {
    this.cv = canvas; this.g = canvas.getContext('2d');
    this.ui = ui;
    this.img = {};
    for (const k of ['plain', 'shed', 'train']) { const im = new Image(); im.src = images[ui[k]]; this.img[k] = im; }
    let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    this.stars = Array.from({ length: 110 }, () => [rnd() * VW * 1.4 - VW * 0.2, rnd() * VH * 0.6, 0.6 + rnd() * 1.6, rnd() * 6]);
    this.puffs = [];
    this.layout();
  }

  // the peak on the shot's frame, and the helix round it
  layout() {
    const [pw, ph] = this.ui.plain_size, k = MH / ph;
    this.mw = pw * k; this.mx = VW * 0.5 - this.mw / 2; this.my = BASE - MH;
    const rows = this.ui.outline.map(([y, l, r]) => [this.my + y * k, this.mx + l * k, this.mx + r * k]);
    this.edge = (y) => {                         // the peak's left and right edge at a height of the shot
      let i = rows.findIndex((r) => r[0] >= y);
      if (i < 0) i = rows.length - 1; if (i === 0) return [rows[0][1], rows[0][2]];
      const [y0, l0, r0] = rows[i - 1], [y1, l1, r1] = rows[i], f = (y - y0) / Math.max(1, y1 - y0);
      return [l0 + (l1 - l0) * f, r0 + (r1 - r0) * f];
    };
    this.TH1 = TH0 + TURNS * 2 * Math.PI;
    const y0 = BASE - 34, y1 = BASE - MH * 0.7;
    this.at = (th, inset = 0.97) => {            // a point of the helix: x, y on the shot, and whether it's on the near side
      const h = clamp((th - TH0) / (this.TH1 - TH0), 0, 1), y = y0 + (y1 - y0) * h;
      const [l, r] = this.edge(y), c = (l + r) / 2, w = ((r - l) / 2) * inset;
      return { x: c + w * Math.sin(th), y: y + 0.14 * w * Math.cos(th), near: Math.cos(th) > 0, h, w, th };
    };
    // the ledge's near runs (each a list of points across the face)
    const N = 1100;
    this.runs = [];
    let run = null;
    for (let i = 0; i <= N; i++) {
      const p = this.at(TH0 + ((this.TH1 - TH0) * i) / N, 1);
      if (p.near) { if (!run) this.runs.push((run = [])); run.push(p); } else run = null;
    }
  }

  show(on) { this.cv.classList.toggle('on', on); if (!on) this.puffs = []; }

  // where the train is at time t: rolling in along the foot, then on the helix
  trainAt(t) {
    const start = this.at(TH0);
    if (t < CLIMB[0]) {
      const u = ease(clamp((t - ENTER[0]) / (ENTER[1] - ENTER[0]), 0, 1)), x0 = -320;
      return { p: { x: x0 + (start.x - x0) * u, y: start.y, h: 0 }, ang: 0, scale: 1, front: true, fade: 1, u: 0 };
    }
    const u = ease(clamp((t - CLIMB[0]) / (CLIMB[1] - CLIMB[0]), 0, 1)), th = TH0 + (this.TH1 - TH0) * u;
    const p = this.at(th), q = this.at(th + 0.02);
    return { p, ang: clamp(Math.atan2(q.y - p.y, q.x - p.x), -0.45, 0.45), scale: 1 - 0.45 * p.h, front: p.near, u,
             fade: (1 - clamp((u - 0.96) / 0.04, 0, 1)) * clamp(Math.cos(th) / 0.22, 0, 1) };   // (slipping round the edge, into the shed)
  }

  // the ledge, drawn over the peak: its shadowed face, the snow on it, little drips off its edge, the rails
  ledge(g) {
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const r of this.runs) {
      const s = 1 - 0.45 * r[0].h;
      const line = (dy, wid, col) => { g.strokeStyle = col; g.lineWidth = wid; g.beginPath(); r.forEach((p, i) => (i ? g.lineTo(p.x, p.y + dy * s) : g.moveTo(p.x, p.y + dy * s))); g.stroke(); };
      line(16, 28 * s, 'rgba(46,48,90,0.92)');                    // the ledge's face, in shadow
      line(4, 26 * s, '#f4f5fb');                                  // the snow on it
      line(-3, 7 * s, 'rgba(255,255,255,0.95)');                   // (its lit lip)
      g.fillStyle = '#eef0f8';                                     // drips of snow off its front edge
      for (let i = 3; i < r.length - 3; i += 9) {
        const p = r[i], d = (6 + 5 * Math.sin(i * 1.7)) * s;
        g.beginPath(); g.moveTo(p.x - 4 * s, p.y + 27 * s); g.lineTo(p.x + 4 * s, p.y + 27 * s); g.lineTo(p.x, p.y + 27 * s + d); g.fill();
      }
      line(-1.5, 3 * s, '#6e4528'); line(4.5, 3 * s, '#6e4528'); // the rails
      g.strokeStyle = 'rgba(90,60,40,0.75)'; g.lineWidth = 1.6 * s;
      for (let i = 0; i < r.length; i += 5) { const p = r[i]; g.beginPath(); g.moveTo(p.x - 0.5, p.y - 3.5 * s); g.lineTo(p.x + 0.5, p.y + 7 * s); g.stroke(); }
    }
  }

  // the moment t seconds into the shot
  draw(t) {
    const cv = this.cv, g = this.g, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const { plain, shed, train } = this.img;
    const T = this.trainAt(t);
    // the shot: wide, then in on the train, rising with it (its sway across the face only half followed), wide again at the shed
    const inK = ease(clamp((t - 1.2) / 1.6, 0, 1)) * (1 - ease(clamp((t - 9.2) / 1.4, 0, 1)));
    const zoom = 1 + 0.55 * inK, fx = VW / 2 + (T.p.x - VW / 2) * 0.45 * inK, fy = VH * 0.5 + (T.p.y - 120 - VH * 0.5) * inK;
    const sc = Math.max(W / VW, H / VH) * zoom;
    g.setTransform(sc, 0, 0, sc, W / 2 - fx * sc, H / 2 - fy * sc);
    // the night, and the northern lights still overhead
    const sky = g.createLinearGradient(0, -200, 0, VH);
    sky.addColorStop(0, '#0b1230'); sky.addColorStop(0.7, '#25305e'); sky.addColorStop(1, '#3a4478');
    g.fillStyle = sky; g.fillRect(-VW, -VH, VW * 3, VH * 3);
    for (const [col, y0, a] of [['rgba(80,230,170,0.16)', 150, 0], ['rgba(170,110,230,0.14)', 220, 1.7], ['rgba(90,200,220,0.12)', 110, 3.1]]) {
      g.strokeStyle = col; g.lineWidth = 90; g.lineCap = 'round'; g.beginPath();
      for (let x = -300; x <= VW + 300; x += 40) { const y = y0 + 40 * Math.sin(x / 260 + a + t * 0.25); x === -300 ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.stroke();
    }
    for (const [x, y, r, ph] of this.stars) {
      g.globalAlpha = 0.45 + 0.4 * Math.sin(t * 1.7 + ph);
      g.fillStyle = '#f4dc8e'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    if (!plain.naturalWidth) return;
    const th_ = 96 * T.scale, tw = th_ * train.naturalWidth / Math.max(1, train.naturalHeight);
    const drawTrain = () => {
      if (!train.naturalWidth || T.fade <= 0) return;
      g.save(); g.translate(T.p.x, T.p.y + 5 * T.scale); g.rotate(T.ang);
      g.globalAlpha = T.fade; g.shadowColor = 'rgba(0,0,0,0.4)'; g.shadowBlur = 6; g.shadowOffsetY = 3;
      g.drawImage(train, -tw * 0.75, -th_, tw, th_);             // (the loco leads, at the right of the picture)
      g.restore();
    };
    if (!T.front) drawTrain();                   // round the back: behind the peak
    g.save(); g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 18; g.shadowOffsetX = 8; g.shadowOffsetY = 10;
    g.drawImage(plain, this.mx, this.my, this.mw, MH); g.restore();
    const start = this.at(TH0);                  // the line coming in along the foot
    g.strokeStyle = '#6e4528'; g.lineWidth = 3;
    for (const dy of [-1.5, 4.5]) { g.beginPath(); g.moveTo(-400, start.y + dy); g.lineTo(start.x, start.y + dy); g.stroke(); }
    this.ledge(g);
    const end = this.at(this.TH1), shH = 84, shW = shH * shed.naturalWidth / Math.max(1, shed.naturalHeight);
    if (T.front) drawTrain();
    if (shed.naturalWidth) g.drawImage(shed, end.x - shW * 0.5, end.y - shH * 0.88, shW, shH);
    // steam from the chimney while it's in sight
    if ((this.nextPuff = (this.nextPuff ?? 0) - 1 / 30) <= 0 && T.front && T.fade > 0.5 && t > ENTER[0]) {
      this.nextPuff = 0.2;
      this.puffs.push({ x: T.p.x + Math.cos(T.ang) * tw * 0.12, y: T.p.y - th_ * 0.95, r: th_ * 0.11, a: 0.9 });
    }
    for (const q of this.puffs) { q.y -= 1.1; q.x -= 0.5; q.r *= 1.012; q.a *= 0.972; g.globalAlpha = q.a; g.fillStyle = '#f2f0f6'; g.beginPath(); g.arc(q.x, q.y, q.r, 0, Math.PI * 2); g.fill(); }
    this.puffs = this.puffs.filter((q) => q.a > 0.05);
    g.globalAlpha = 1;
    g.fillStyle = '#e9ecf6';                     // drifts across the foot of the shot
    for (let j = -2; j < 11; j++) { g.beginPath(); g.ellipse(j * 200 - 40, 912 + 14 * Math.sin(j * 1.7), 170, 60, 0, 0, Math.PI * 2); g.fill(); }
  }
}
