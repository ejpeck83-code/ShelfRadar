// The ticket: the show starts when it's punched, and it's punched like a conductor does it: each tap
// punches the next letter of the child's name through the card (or, with no name, the next shape: a
// star, a heart, a moon, a tree, a bell), each one a quick flurry of little round holes with the
// punch's clicks and the bits of card falling away. When the word is done (or the tapping stops for a
// moment: the conductor finishes it), a ding, the ticket flies off, and the travellers board. Every
// train has its ticket: it comes up again at the town after the curtain.
//   The ticket's art: theatre/pipeline/ticket.py.
const SIZE = [1000, 460], FACE = [256, 980], ROW_Y = 262, HOLE = 4.4, PITCH = 11;
const IDLE = 3.5;                          // seconds without a tap before the conductor finishes the word
const SHAPES = ['STAR', 'HEART', 'MOON', 'TREE', 'BELL'];

// a 5x7 dot font for the names (A to Z) and 7x7 shapes, row by row; '#' is a hole
const GLYPHS = {
  A: '.###. #...# #...# ##### #...# #...# #...#', B: '####. #...# #...# ####. #...# #...# ####.', C: '.###. #...# #.... #.... #.... #...# .###.',
  D: '####. #...# #...# #...# #...# #...# ####.', E: '##### #.... #.... ####. #.... #.... #####', F: '##### #.... #.... ####. #.... #.... #....',
  G: '.###. #...# #.... #.### #...# #...# .####', H: '#...# #...# #...# ##### #...# #...# #...#', I: '.###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.',
  J: '..### ...#. ...#. ...#. ...#. #..#. .##..', K: '#...# #..#. #.#.. ##... #.#.. #..#. #...#', L: '#.... #.... #.... #.... #.... #.... #####',
  M: '#...# ##.## #.#.# #.#.# #...# #...# #...#', N: '#...# ##..# #.#.# #..## #...# #...# #...#', O: '.###. #...# #...# #...# #...# #...# .###.',
  P: '####. #...# #...# ####. #.... #.... #....', Q: '.###. #...# #...# #...# #.#.# #..#. .##.#', R: '####. #...# #...# ####. #.#.. #..#. #...#',
  S: '.#### #.... #.... .###. ....# ....# ####.', T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..', U: '#...# #...# #...# #...# #...# #...# .###.',
  V: '#...# #...# #...# #...# #...# .#.#. ..#..', W: '#...# #...# #...# #.#.# #.#.# #.#.# .#.#.', X: '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
  Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..', Z: '##### ....# ...#. ..#.. .#... #.... #####', STAR: '...#... ..###.. ####### .#####. ..###.. .##.##. ##...##',
  HEART: '.##.##. ####### ####### ####### .#####. ..###.. ...#...', MOON: '..####. .##.... ##..... ##..... ##..... .##.... ..####.', TREE: '...#... ..###.. .#####. ..###.. .#####. ####### ...#...',
  BELL: '...#... ..###.. .#####. .#####. .#####. ####### ...#...',
};
function holes(key) {
  const rows = GLYPHS[key].split(' '), out = [];
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === '#') out.push([x, y]); });
  return { w: rows[0].length, h: rows.length, dots: out };
}

export class Ticket {
  constructor(src, onPunched, sfx, reduced) {
    this.onPunched = onPunched; this.sfx = sfx; this.reduced = reduced;
    this.el = document.getElementById('ticket');
    this.cv = this.el.querySelector('canvas');
    this.cv.width = SIZE[0]; this.cv.height = SIZE[1];
    this.g = this.cv.getContext('2d');
    this.img = new Image();
    this.ready = new Promise((res) => { this.img.onload = res; this.img.onerror = res; });
    this.img.src = src;
    this.state = 'away';                  // away | up (taking punches) | done (flying off)
    this.name = '';
    this.timer = null;
  }

  // the word punched: the name's letters (up to 8), or the shapes
  word() {
    const n = (this.name || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8);
    return n ? n.split('') : SHAPES;
  }
  setName(n) { this.name = n || ''; }

  // a fresh ticket comes up
  async show() {
    await this.ready;
    this.g.globalCompositeOperation = 'source-over';
    this.g.clearRect(0, 0, SIZE[0], SIZE[1]);
    this.g.drawImage(this.img, 0, 0, SIZE[0], SIZE[1]);
    this.el.classList.remove('away', 'punched', 'jolt');
    this.el.hidden = false;
    void this.el.offsetWidth;             // (restart its entrance)
    this.el.classList.add('up');
    this.state = 'up';
    this.done = 0; this.queue = 0; this.busy = false;
    clearTimeout(this.timer);
  }

  get up() { return this.state === 'up'; }

  // a tap (anywhere: the conductor punches the next letter); true if the ticket took it
  punch() {
    if (this.state !== 'up') return false;
    this.queue++;
    if (!this.busy) this.next();
    return true;
  }

  // nobody's tapping: the conductor punches the rest himself
  finish() {
    if (this.state !== 'up') return;
    this.queue = this.word().length - this.done;
    if (!this.busy) this.next();
  }

  next() {
    clearTimeout(this.timer);
    const word = this.word();
    if (this.done >= word.length) { this.close(); return; }
    if (this.queue <= 0) { this.timer = setTimeout(() => this.finish(), IDLE * 1000); return; }
    this.queue--; this.busy = true;
    const i = this.done++, key = word[i];
    // where this letter goes: the word centred across the ticket's face
    const span = FACE[1] - FACE[0], cell = Math.min(80, span / word.length);
    const scale = Math.min(1, cell / 78);
    const { w, h, dots } = holes(key);
    const ox = FACE[0] + (span - cell * word.length) / 2 + cell * i + (cell - (w - 1) * PITCH * scale) / 2;
    const oy = ROW_Y - ((h - 1) * PITCH * scale) / 2;
    const order = dots.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const step = this.reduced ? 0 : Math.max(14, 380 / order.length);
    if (this.sfx) { this.sfx.play('punch'); this.sfx.play('flurry', order.length); }
    this.el.classList.remove('jolt'); void this.el.offsetWidth; this.el.classList.add('jolt');
    order.forEach(([cx, cy], k) => setTimeout(() => this.hole(ox + cx * PITCH * scale, oy + cy * PITCH * scale, HOLE * scale, k % 3 === 0), k * step));
    setTimeout(() => { this.busy = false; this.next(); }, order.length * step + 120);
  }

  // one little round hole, its cut edge, and (now and then) its bit of card falling
  hole(x, y, r, chad) {
    const g = this.g;
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'source-atop';
    g.beginPath(); g.arc(x, y, r + 1, 0, Math.PI * 2); g.lineWidth = 1.6; g.strokeStyle = 'rgba(90,55,30,0.5)'; g.stroke();
    g.globalCompositeOperation = 'source-over';
    if (!chad || this.reduced) return;
    const b = this.cv.getBoundingClientRect(), s = b.width / SIZE[0];
    const d = document.createElement('div');
    d.className = 'chad';
    const px = Math.max(3, r * 2 * s);
    d.style.width = d.style.height = px + 'px';
    d.style.left = b.left + (x - r) * s + 'px'; d.style.top = b.top + (y - r) * s + 'px';
    document.body.appendChild(d);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      d.style.transform = `translate(${(Math.random() - 0.5) * 60}px, ${120 + Math.random() * 160}px)`;
      d.style.opacity = '0';
    }));
    setTimeout(() => d.remove(), 1200);
  }

  // the word is done: a ding, the ticket goes, the show starts
  close() {
    if (this.state !== 'up') return;
    this.state = 'done';
    clearTimeout(this.timer);
    setTimeout(() => { if (this.sfx) this.sfx.play('ding'); }, 150);
    setTimeout(() => { this.el.classList.add('away'); if (this.sfx) this.sfx.play('whoosh'); }, this.reduced ? 300 : 650);
    setTimeout(() => { this.el.classList.remove('up'); this.state = 'away'; this.onPunched(); }, this.reduced ? 450 : 1000);
  }

  hide() { clearTimeout(this.timer); this.el.classList.remove('up'); this.el.classList.add('away'); this.state = 'away'; }
}
