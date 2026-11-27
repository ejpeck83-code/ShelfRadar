// Sound, WebAudio: the tune from the sketch's tune.h played as a little music box (it fits a
// handmade world better than the buzzer's square wave), and the train: chuffs, the three-chime
// whistle, the station bell, rail clicks, brakes, steam, and wind on the drop.
import { TUNE } from './tune.gen.js';

export class Sound {
  constructor() { this.ctx = null; this.musicOn = true; this.ducked = true; this.pos = 0; this.next = 0; }

  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = (this.ctx = new C());
    this.master = ctx.createGain(); this.master.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);
    this.music = ctx.createGain(); this.music.gain.value = 0; this.music.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.55; this.sfx.connect(this.master);
    this.decodeTrack();
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    // wind: looping filtered noise, level set each frame
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.6;
    this.wind = ctx.createGain(); this.wind.gain.value = 0;
    src.connect(bp).connect(this.wind).connect(this.sfx); src.start();
    this.timer = setInterval(() => this.schedule(), 60);
  }

  hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  // the music box: a plucked tine (fundamental, a bright partial, a soft octave) that rings down
  tine(n, t, dur) {
    const ctx = this.ctx, f = this.hz(n - 12), g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + Math.min(2.4, 0.6 + dur * 2.2));
    g.connect(this.music);
    for (const [mul, amp] of [[1, 1], [2, 0.22], [4.01, 0.05], [3.0, 0.04]]) {
      const o = ctx.createOscillator(), a = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * mul; a.gain.value = amp;
      o.connect(a).connect(g); o.start(t); o.stop(t + 2.5);
    }
  }

  schedule() {
    const ctx = this.ctx;
    if (!ctx || this.ducked || !this.musicOn) { this.next = 0; return; }
    if (!this.next) this.next = ctx.currentTime + 0.1;
    while (this.next < ctx.currentTime + 0.4) {
      const T = this.tune || TUNE;
      if (this.pos >= T.length) this.pos = 0;
      const [n, ms] = T[this.pos];
      const k = this.tempo || 1;            // (slower as the music box winds down)
      if (n) this.tine(n, this.next, (ms / 1000) * k);
      this.next += (ms / 1000) * k;
      this.pos = (this.pos + 1) % T.length;
    }
  }

  // the score drops out for the big moments and comes back in from the top afterwards
  // goodnight: the music box slows and fades away over `sec` seconds, then stops
  windDown(sec = 16) {
    if (!this.ctx) return;
    this.tempo = 1.5;
    const g = this.music.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + sec);
    clearTimeout(this.windT);
    this.windT = setTimeout(() => { this.ducked = true; this.tempo = 1; }, sec * 1000 + 100);
    this.setWind(0);
  }

  // the grown-ups' own cocoa song (an audio file chosen on this device, never part of the build): its
  // silent lead-in skipped, faded in over the music box (which fades out), faded out again after
  async setTrack(bytes) {
    this.trackBytes = bytes; this.track = null;
    if (bytes && this.ctx) await this.decodeTrack();
  }
  async decodeTrack() {
    if (!this.trackBytes || !this.ctx || this.track) return;
    try {
      const buf = await this.ctx.decodeAudioData(this.trackBytes.slice(0));
      const d = buf.getChannelData(0);
      let i = 0; while (i < d.length && Math.abs(d[i]) < 0.02) i++;
      this.track = buf; this.trackFrom = Math.max(0, i / buf.sampleRate - 0.05);
    } catch (e) { this.track = null; }
  }
  playTrack() {
    if (!this.ctx || !this.track || this.trackSrc) return false;
    const ctx = this.ctx, t = ctx.currentTime, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = this.track; src.loop = true; src.loopStart = this.trackFrom; src.loopEnd = this.track.duration;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(this.musicOn ? 0.75 : 0, t + 1.5);
    src.connect(g).connect(this.master); src.start(t, this.trackFrom);
    this.trackSrc = src; this.trackGain = g;
    const m = this.music.gain; m.cancelScheduledValues(t); m.setValueAtTime(m.value, t); m.linearRampToValueAtTime(0, t + 1.2);
    return true;
  }
  stopTrack(fade = 2.2) {
    if (!this.trackSrc) return;
    const t = this.ctx.currentTime, g = this.trackGain.gain, src = this.trackSrc;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + fade);
    src.stop(t + fade + 0.05); this.trackSrc = null;
    const m = this.music.gain; m.cancelScheduledValues(t); m.setValueAtTime(m.value, t);
    m.linearRampToValueAtTime(this.musicOn && !this.ducked ? 0.5 : 0, t + fade);
    this.pos = 0; this.next = 0;                          // (the theme again, from its top)
  }

  // another tune for a while (null: back to the theme), from its top
  setTune(t) { if (this.tune === t) return; this.tune = t; this.pos = 0; this.next = 0; }

  duck(on) {
    if (!on) { clearTimeout(this.windT); this.tempo = 1; }
    if (!this.ctx || on === this.ducked) return;
    this.ducked = on;
    const g = this.music.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    if (on) g.linearRampToValueAtTime(0, t + 0.8);
    else { this.pos = 0; this.next = 0; g.linearRampToValueAtTime(this.musicOn ? 0.5 : 0, t + 0.3); }
  }
  toggleMusic() {
    if (this.trackGain) this.trackGain.gain.value = this.musicOn ? 0 : 0.75;   // (the cocoa song mutes with the music)
    this.musicOn = !this.musicOn;
    if (this.ctx) this.music.gain.value = this.musicOn && !this.ducked ? 0.5 : 0;
  }

  noiseBurst(t, dur, freq, q, gain, type = 'bandpass') {
    const ctx = this.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(f).connect(g).connect(this.sfx);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }

  chuff(strength) { if (this.ctx) this.noiseBurst(this.ctx.currentTime, 0.09 + strength * 0.08, 700 + Math.random() * 300, 1.2, 0.35 * strength); }
  click() { if (this.ctx) this.noiseBurst(this.ctx.currentTime, 0.03, 3200, 4, 0.18); }
  hiss() { if (this.ctx) this.noiseBurst(this.ctx.currentTime, 2.2, 4200, 0.7, 0.35, 'highpass'); }

  whistle(long = true) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const parts = long ? [[t, 0.45], [t + 0.55, 1.1]] : [[t, 0.22], [t + 0.3, 0.26]];
    for (const [t0, d] of parts) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.16, t0 + 0.06);
      g.gain.setValueAtTime(0.16, t0 + d - 0.08); g.gain.linearRampToValueAtTime(0, t0 + d);
      g.connect(this.sfx);
      for (const f of [554, 698, 831]) {
        const o = ctx.createOscillator(), v = ctx.createOscillator(), vg = ctx.createGain();
        o.type = 'triangle'; o.frequency.value = f;
        v.frequency.value = 5.5; vg.gain.value = f * 0.006; v.connect(vg).connect(o.frequency);
        o.connect(g); o.start(t0); o.stop(t0 + d + 0.05); v.start(t0); v.stop(t0 + d + 0.05);
      }
      this.noiseBurst(t0, d, 1800, 0.8, 0.05);
    }
  }

  bell(times = 4) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    for (let i = 0; i < times; i++) {
      const t = ctx.currentTime + i * 0.5;
      for (const [mul, amp, dec] of [[1, 0.2, 1.4], [2.0, 0.08, 0.9], [2.76, 0.06, 0.6], [5.4, 0.03, 0.3]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880 * mul;
        g.gain.setValueAtTime(amp, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dec);
        o.connect(g).connect(this.sfx); o.start(t); o.stop(t + dec + 0.05);
      }
    }
  }

  squeal() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    for (const f of [2380, 2460]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 0.94, t + 1.6);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + 0.2); g.gain.linearRampToValueAtTime(0, t + 1.7);
      o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 1.8);
    }
  }

  setWind(level) { if (this.ctx) this.wind.gain.setTargetAtTime(level * 0.18, this.ctx.currentTime, 0.3); }
}
