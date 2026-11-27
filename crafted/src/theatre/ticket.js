// The ticket: the show starts when it's punched. A papercraft ticket (theatre/pipeline/ticket.py)
// comes up over the town's station; a tap punches a star out of it where the tap landed (anywhere
// else on the screen punches the middle of it), the little card star tumbles away, the ticket flies
// off, and the travellers board. Every train has its ticket: it comes up again at the town after
// the curtain.
const SIZE = [1000, 460], STUB = 236, R = 44;

function starPath(g, x, y, r, rot) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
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
    this.state = 'away';                  // away | up | punched
  }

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
  }

  get up() { return this.state === 'up'; }

  // punch it at a screen point (null: the middle of its face); true if it took the tap
  punch(cx, cy) {
    if (this.state !== 'up') return false;
    this.state = 'punched';
    const b = this.cv.getBoundingClientRect();
    let x = SIZE[0] * 0.62, y = SIZE[1] * 0.5;
    if (cx != null && cx >= b.left && cx <= b.right && cy >= b.top && cy <= b.bottom) {
      x = ((cx - b.left) / b.width) * SIZE[0]; y = ((cy - b.top) / b.height) * SIZE[1];
    }
    x = Math.max(STUB + R + 20, Math.min(SIZE[0] - R - 30, x)); y = Math.max(R + 26, Math.min(SIZE[1] - R - 26, y));
    const rot = (Math.random() - 0.5) * 0.5, g = this.g;
    // the star that comes out: a copy of the card under the punch
    const chip = document.createElement('canvas');
    chip.width = chip.height = 2 * R + 8;
    const cg = chip.getContext('2d');
    starPath(cg, R + 4, R + 4, R, rot); cg.clip();
    cg.drawImage(this.cv, x - R - 4, y - R - 4, chip.width, chip.height, 0, 0, chip.width, chip.height);
    // the hole, and its cut edge
    g.globalCompositeOperation = 'destination-out';
    starPath(g, x, y, R, rot); g.fill();
    g.globalCompositeOperation = 'source-atop';
    starPath(g, x, y, R + 1.5, rot); g.lineWidth = 4; g.strokeStyle = 'rgba(90,55,30,0.45)'; g.stroke();
    g.globalCompositeOperation = 'source-over';
    // it tumbles away
    chip.className = 'chip';
    const s = b.width / SIZE[0];
    chip.style.width = chip.width * s + 'px'; chip.style.height = chip.height * s + 'px';
    chip.style.left = b.left + (x - R - 4) * s + 'px'; chip.style.top = b.top + (y - R - 4) * s + 'px';
    document.body.appendChild(chip);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const dx = (Math.random() - 0.3) * 120;
      chip.style.transform = `translate(${dx}px, ${window.innerHeight * 0.7}px) rotate(${(Math.random() < 0.5 ? -1 : 1) * 540}deg)`;
      chip.style.opacity = '0';
    }));
    setTimeout(() => chip.remove(), 1600);
    if (this.sfx) this.sfx.play('punch');
    this.el.classList.add('jolt');
    // then the ticket goes and the show starts
    setTimeout(() => {
      this.el.classList.add('away');
      if (this.sfx) this.sfx.play('whoosh');
    }, this.reduced ? 350 : 700);
    setTimeout(() => { this.el.classList.remove('up'); this.state = 'away'; this.onPunched(); }, this.reduced ? 500 : 1050);
    return true;
  }

  hide() { this.el.classList.remove('up'); this.el.classList.add('away'); this.state = 'away'; }
}
