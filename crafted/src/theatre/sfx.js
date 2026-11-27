// The theatre's little sounds for taps (and the ticket punch): synthesized on the game's Sound (its
// context, its noise buffer, its sfx bus), so there is nothing to load. Each is short and soft: a
// toddler will tap the same owl forty times.
const PENTA = [0, 2, 4, 7, 9];

export class Sfx {
  constructor(sound) { this.s = sound; this.last = {}; this.lastAny = 0; this.note = 0; }

  get ctx() { return this.s.ctx; }

  // one voice: an oscillator through an envelope (freq: a number or [[t, f], ...] ramps from t0)
  tone(t0, dur, type, freq, gain, { attack = 0.006, filter = null, vib = 0, vibHz = 0 } = {}) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    if (Array.isArray(freq)) { o.frequency.setValueAtTime(freq[0][1], t0); for (const [dt, f] of freq.slice(1)) o.frequency.exponentialRampToValueAtTime(f, t0 + dt); }
    else o.frequency.value = freq;
    if (vib) { const v = ctx.createOscillator(), vg = ctx.createGain(); v.frequency.value = vibHz; vg.gain.value = vib; v.connect(vg).connect(o.frequency); v.start(t0); v.stop(t0 + dur + 0.05); }
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    let out = o;
    if (filter) { const f = ctx.createBiquadFilter(); f.type = filter[0]; f.frequency.value = filter[1]; f.Q.value = filter[2] ?? 1; out = o.connect(f); }
    out.connect(g).connect(this.s.sfx);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  noise(t0, dur, freq, q, gain, type = 'bandpass') { this.s.noiseBurst(t0, dur, freq, q, gain, type); }

  // play a named sound (rate limited: the same sound no more than every 0.14 s)
  play(name, arg) {
    if (!this.ctx || !this[name]) return;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] || -1) < 0.14 || now - this.lastAny < 0.05) return;
    this.last[name] = now; this.lastAny = now;
    this[name](now + 0.01, arg);
  }

  pop(t) { this.tone(t, 0.12, 'sine', [[0, 620], [0.09, 180]], 0.22); this.noise(t, 0.02, 2400, 2, 0.08); }
  boing(t) { this.tone(t, 0.55, 'sine', [[0, 180], [0.08, 330], [0.5, 150]], 0.2, { vib: 40, vibHz: 13 }); }
  knock(t) { for (const d of [0, 0.15]) { this.tone(t + d, 0.12, 'sine', [[0, 210], [0.1, 120]], 0.3); this.noise(t + d, 0.05, 700, 1.5, 0.18, 'lowpass'); } }
  thud(t) { this.tone(t, 0.25, 'sine', [[0, 110], [0.2, 48]], 0.35); this.noise(t, 0.12, 300, 0.8, 0.2, 'lowpass'); }
  clack(t) { this.noise(t, 0.035, 3000, 4, 0.2); this.noise(t + 0.11, 0.035, 2600, 4, 0.16); }
  tink(t) { this.tone(t, 0.35, 'sine', 2637, 0.06); this.tone(t, 0.25, 'sine', 4186, 0.03); }
  plip(t) { this.tone(t, 0.09, 'sine', [[0, 420], [0.07, 1300]], 0.18); }
  pff(t) { this.noise(t, 0.28, 2200, 0.6, 0.14); }
  rustle(t) { for (let i = 0; i < 5; i++) this.noise(t + i * 0.06, 0.09, 2600 + i * 200, 0.7, 0.07); }
  flap(t) { for (let i = 0; i < 3; i++) this.noise(t + i * 0.09, 0.06, 900, 1, 0.14); }
  ticktock(t) { this.noise(t, 0.03, 2800, 5, 0.22); this.noise(t + 0.32, 0.03, 1700, 5, 0.22); }

  // a bell-like chime on the pentatonic scale (each one the next note up: tapping plays a tune)
  chime(t, n) {
    const step = n ?? this.note++;
    const m = 72 + PENTA[step % 5] + 12 * (Math.floor(step / 5) % 2);
    const f = this.s.hz(m);
    this.tone(t, 1.2, 'sine', f, 0.11); this.tone(t, 0.6, 'sine', f * 2.76, 0.025); this.tone(t, 0.3, 'sine', f * 5.4, 0.012);
  }
  sparkle(t) { [0, 2, 4, 7].forEach((k, i) => this.chime(t + i * 0.07, k + 5)); }
  carol(t) { [0, 2, 4, 5, 7, 9].forEach((k, i) => this.chime(t + i * 0.11, k)); }   // the giant tree: a run up the scale

  hoot(t) { for (const [d, len] of [[0, 0.22], [0.3, 0.42]]) { this.tone(t + d, len, 'sine', [[0, 410], [len, 360]], 0.2, { attack: 0.05, filter: ['lowpass', 900] }); this.noise(t + d, len, 400, 0.8, 0.04, 'lowpass'); } }
  bark(t) { for (const d of [0, 0.22]) this.tone(t + d, 0.16, 'sawtooth', [[0, 260], [0.05, 420], [0.15, 300]], 0.12, { filter: ['bandpass', 900, 1.2] }); }
  growl(t) { this.tone(t, 0.7, 'sawtooth', [[0, 95], [0.35, 120], [0.7, 85]], 0.14, { attack: 0.08, filter: ['lowpass', 420], vib: 6, vibHz: 22 }); }
  snort(t) { this.noise(t, 0.12, 1100, 0.7, 0.2); this.noise(t + 0.18, 0.16, 900, 0.7, 0.18); }
  squeak(t) { for (const d of [0, 0.11]) this.tone(t + d, 0.08, 'sine', [[0, 1700], [0.07, 2700]], 0.1); }
  yip(t) { this.tone(t, 0.14, 'triangle', [[0, 850], [0.05, 1400], [0.13, 1000]], 0.12); }
  chitter(t) { for (let i = 0; i < 5; i++) this.tone(t + i * 0.05, 0.04, 'triangle', [[0, 2200], [0.04, 2900]], 0.06); }

  // people: a little run of 'hee hee' notes, higher for the elves and children, lower for grownups
  giggle(t, who = 1) {
    const base = 520 * who;
    for (let i = 0; i < 4; i++) { const f = base * (1 + 0.06 * (i % 2) - 0.03 * i); this.tone(t + i * 0.1, 0.09, 'triangle', [[0, f * 1.12], [0.08, f]], 0.09, { vib: f * 0.02, vibHz: 18 }); }
  }
  ding(t) { this.s.bell(1); }
  jingle(t) {
    for (let i = 0; i < 9; i++) {
      const d = i * 0.045 + Math.random() * 0.02, f = 2400 + Math.random() * 2600;
      this.tone(t + d, 0.12, 'sine', f, 0.035); this.tone(t + d, 0.08, 'sine', f * 1.5, 0.015);
    }
  }
  // a mountain answers: one soft whistle note and its echo
  echo(t) { [[0, 0.12], [0.42, 0.05], [0.84, 0.02]].forEach(([d, g]) => this.tone(t + d, 0.3, 'triangle', 698, g, { attack: 0.04, vib: 4, vibHz: 5.5 })); }
  toot(t) { this.s.whistle(false); }

  // the ticket punch: a click, the spring, the chunk through the card
  punch(t) {
    this.noise(t, 0.03, 3600, 3, 0.25);
    this.tone(t + 0.02, 0.12, 'sine', [[0, 160], [0.1, 70]], 0.4);
    this.noise(t + 0.03, 0.14, 500, 0.7, 0.3, 'lowpass');
    this.tone(t + 0.09, 0.2, 'triangle', [[0, 1400], [0.2, 900]], 0.03);
  }
  // the punch going through, hole after hole (n holes over the letter's few tenths of a second)
  flurry(t, n = 16) {
    const step = Math.max(0.014, 0.38 / n);
    for (let i = 0; i < n; i++) this.noise(t + i * step, 0.012, 3400 + (i % 3) * 300, 6, 0.1);
  }
  whoosh(t) { this.noise(t, 0.45, 1200, 0.5, 0.12); }
  // the coach's side folding: a card flap, a soft knock as it lands
  fold(t) { this.noise(t, 0.35, 700, 0.6, 0.1); this.tone(t + 0.5, 0.12, 'sine', [[0, 160], [0.1, 90]], 0.18); }
  // cocoa poured: a filling note rising under a little bubbling
  pour(t) {
    this.tone(t, 0.9, 'sine', [[0, 280], [0.85, 620]], 0.05, { attack: 0.08 });
    for (let i = 0; i < 7; i++) this.noise(t + 0.05 + i * 0.11 + Math.random() * 0.04, 0.06, 420 + Math.random() * 300, 3, 0.09, 'bandpass');
  }
}
