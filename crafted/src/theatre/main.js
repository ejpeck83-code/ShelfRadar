// North Pole Express: the papercraft theatre. The whole ride, from the town's station to the North Pole.
// The show starts when the ticket is punched (a tap); then a tap on anything on the stage makes it
// answer (src/theatre/pokes.js). The bedtime ride (about three minutes) or the long way (all of it).
// Controls: tap / Space / Enter = punch the ticket (a letter a tap); W = whistle; C = camera; M = music.
// URL hooks for pictures: ?still=1 (time stops after ?t seconds), ?t=<s>, ?view=stage|close,
// ?r=<route cm> (jump along the line), ?at=town|boarding|arrived (the stations), ?hud=0,
// ?ride=bedtime|long (a jump along the line means the long way unless this says otherwise),
// ?cocoa=<s> and ?fly=<s> (a moment of the hot cocoa, of Santa's flight over the tundra).
// For sharing: ?name=<name> (the name the conductor punches into the ticket).
import * as THREE from 'three';
import { Stage, HERO_POS, HERO_AIM, FOV, CAMZ } from './stage.js';
import { blockout } from './blockout.js';
import { Ride } from './ride.js';
import { Sound } from '../audio/audio.js';
import { Sfx } from './sfx.js';
import { Pokes } from './pokes.js';
import { Ticket } from './ticket.js';
import { SpiralView } from './spiral.js';
import { COCOA_R, FLYBY_R } from './rideSim.js';

const Q = new URLSearchParams(location.search);
const still = Q.get('still') === '1';
const $ = (id) => document.getElementById(id);
if (Q.get('hud') === '0') document.body.classList.add('nohud');

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: still });
renderer.info.autoReset = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Number(Q.get('pr') || 2)));
$('stage').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#141c38');   // the night sky's navy: an edge of the stage reads as sky, not a hole
const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 1, 6000);

const sound = new Sound();
const sfx = new Sfx(sound);
const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let started = false;
let captionTimer = 0;
function caption(text) { $('caption').textContent = text; $('caption').classList.add('show'); captionTimer = 3.2; }
function fade(on) { $('curtain').classList.remove('quick'); $('curtain').classList.toggle('down', on); }
// goodnight (the bedtime ride's end): the stage dims, the music box winds down, the screen may sleep
function goodnight(on) {
  document.body.classList.toggle('goodnight', on);
  $('caption').classList.remove('show');
  if (on) { sound.windDown(18); if (wake) { wake.release().catch(() => {}); wake = null; } }
  else { sound.duck(false); keepAwake(); }
}
let quickT = 0;
// the spiral climb's wide shot, drawn over the curtain while the ride holds (null: put it away)
let spiralView = null;
function spiralShot(t) {
  if (!spiralView && data.scene.meta.ui.spiral) spiralView = new SpiralView($('spiralview'), data.scene.meta.ui.spiral, data.images);
  if (!spiralView) return;
  if (t == null) spiralView.show(false); else { spiralView.show(true); spiralView.draw(t); }
}
function page(on) {                       // the bedtime ride's page turn: a quick dip of the curtain
  const c = $('curtain'); clearTimeout(quickT);
  c.classList.add('quick'); c.classList.toggle('down', on);
  if (!on) quickT = setTimeout(() => c.classList.remove('quick'), 500);
}

const VIEWS = ['stage', 'close'];
let view = Math.max(0, VIEWS.indexOf(Q.get('view') || 'stage'));
const extra = new THREE.Vector3(), extraAim = new THREE.Vector3();
let camInit = false;

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const data = window.THEATRE;
const stage = new Stage(data.scene, data.images);
let pokes = null;
const ride = new Ride(stage, sound, {
  caption, fade, page, started: () => started, renderer, reducedMotion: reduced, sfx, camera, goodnight,
  artReady: () => artReady,                // (the train waits at the platform for the rest of the art)
  sparkle: (p, n) => pokes && pokes.burst(p, n, 1e6),
  onCut: () => pokes && pokes.clear(),
  spiral: (t) => spiralShot(t),
  autoBoard: () => { if (ticket.state === 'up') ticket.finish(); else if (ticket.state === 'away') ride.board(); },   // nobody's there: the conductor punches it
});
// the ride: bedtime (about three minutes) or the long way; remembered on this device
const RIDES = { bedtime: 'Ride: bedtime', long: 'Ride: the long way' };
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } return null; };
ride.mode = RIDES[Q.get('ride')] ? Q.get('ride') : Q.has('r') || Q.has('at') ? 'long' : RIDES[store('npe.ride')] ? store('npe.ride') : 'bedtime';
function setRide(m, say) {
  ride.mode = m; store('npe.ride', m); menuState();
  if (say) caption(m === 'bedtime' ? 'The bedtime ride: about three minutes' : 'The long way: the whole line');
}
// the ticket: punched, the show starts (the travellers board)
const ticket = new Ticket(data.images[data.scene.meta.ui.ticket], () => begin(), sfx, reduced);
// whose ticket: the name the conductor punches into it (from the link's ?name=, or typed on the title;
// remembered on this device); no name, and he punches shapes
const cleanName = (n) => (n || '').replace(/[^A-Za-z]/g, '').slice(0, 8);
const startName = cleanName(Q.get('name') || store('npe.name') || '');
ticket.setName(startName);
$('whose').value = startName;
$('whose').addEventListener('input', () => {
  const n = cleanName($('whose').value);
  if ($('whose').value !== n) $('whose').value = n;
  store('npe.name', n);
  if (!(ticket.state === 'up' && ticket.done > 0)) ticket.setName(n);   // (not halfway through punching a word)
});
function begin() {
  if (!started) { started = true; sound.duck(false); $('title').classList.add('gone'); }
  ride.board();
}
const NPT = (window.NPT = { ready: false, frames: 0, ride, stage, camera, ticket, sfx });
// recording: advance the ride by dt and draw one frame (tools/theatre_video.mjs)
NPT.step = (dt, act) => { if (act === 'board') ride.board(); tick(dt); renderer.render(scene, camera); return ride.state; };
NPT.tick = (dt) => tick(dt);             // tests: advance without drawing
NPT.scene = scene; NPT.THREE = THREE;   // (tools/theatre_sightlines.mjs draws the pieces as flat ids)
NPT.renderer = renderer; NPT.draw = () => { renderer.info.reset(); renderer.render(scene, camera); return { calls: renderer.info.render.calls, tex: renderer.info.memory.textures }; };

let loaded = false, artReady = false;
// a tap: at the town, it punches the ticket; once the show is on, whatever it lands on answers
function tap(x, y) {
  if (!loaded) return null;               // still cutting out the pieces: the title says so
  // iPhone and iPad: play through the ring/silent switch, like a video would (Safari 16.4+)
  try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { /* older Safari: no audio session */ }
  sound.init();
  keepAwake();
  if (ride.state === 'title') { if (!ticket.punch() && ticket.state === 'away') begin(); return 'ticket'; }   // (each tap: the next letter)
  if ($('curtain').classList.contains('down')) return null;
  return x == null ? null : pokes.tap(x, y);
}
NPT.tap = tap;
// pictures and tests: T seconds into the hot cocoa (the train where the slowing train would have got to)
NPT.cocoaAt = (T) => {
  const d = T < 2.31 ? 16.5 * T - 2.7 * T * T : 23.7 + 4 * (T - 2.31);
  ride.jump(COCOA_R + d); ride.sim.cocoaT = T; ride.sim.v = T < 2.31 ? 16.5 - 5.4 * T : 4;
};
// pictures: a moment of Santa's flight over the tundra (route cm into it, from the ride's own run)
NPT.flyAt = (T) => {
  const D = [[0, 0], [1, 24], [2, 41], [3, 53], [7, 101], [8, 115], [9, 131]];
  let d = 131;
  for (let i = 1; i < D.length; i++) if (T <= D[i][0]) { const [a, da] = D[i - 1], [b, db] = D[i]; d = da + ((T - a) / (b - a)) * (db - da); break; }
  ride.jump(FLYBY_R + d); ride.sim.flyT = T; ride.sim.v = T < 2 ? 31 - 9 * T : 12;
};
function act() { if (ride.state === 'title') tap(null, null); else if (ride.state !== 'goodnight') { sound.init(); ride.whistle(); } }
NPT.rideAgain = () => ride.rideAgain();
function cycleView() { view = (view + 1) % VIEWS.length; menuState(); }
// the grown-up card: which ride, music, camera (the rivet in the corner: press and hold to open it)
function menuState() {
  const m = $('menu');
  if (!m) return;
  for (const b of m.querySelectorAll('[data-ride]')) b.setAttribute('aria-pressed', String(b.dataset.ride === ride.mode));
  for (const b of m.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === VIEWS[view]));
  for (const b of m.querySelectorAll('[data-music]')) b.setAttribute('aria-pressed', String((b.dataset.music === '1') === sound.musicOn));
}
function openMenu(open) {
  $('menu').hidden = !open; $('grownup').setAttribute('aria-expanded', String(open));
  if (open) { menuState(); $('menu').querySelector('button').focus(); }
}
NPT.menu = openMenu;
window.addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;           // (typing a name)
  if (e.target && e.target.closest && e.target.closest('#menu, #grownup') && e.code !== 'Escape') return;   // (the card's own buttons)
  if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); act(); }
  else if (e.code === 'KeyW') { sound.init(); ride.whistle(); }
  else if (e.code === 'KeyC') cycleView();
  else if (e.code === 'KeyM') { sound.init(); sound.toggleMusic(); menuState(); }
  else if (e.code === 'Escape') openMenu(false);
  else if (e.code === 'ArrowRight') ride.sim.boost = true;       // hold → : faster
});
window.addEventListener('keyup', (e) => { if (e.code === 'ArrowRight') ride.sim.boost = false; });
window.addEventListener('blur', () => { ride.sim.boost = false; });
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest && e.target.closest('#grownup, #menu, #goodnight, #whose')) return;
  if (!$('menu').hidden) { openMenu(false); return; }            // (a tap off the card puts it away)
  if (e.isPrimary === false && e.pointerType === 'mouse') return;
  tap(e.clientX, e.clientY);
});
$('b-again').addEventListener('click', (e) => { e.stopPropagation(); sound.init(); ride.rideAgain(); });
document.getElementById('goodnight').addEventListener('pointerdown', (e) => e.stopPropagation());   // (its button isn't a tap on the stage)
$('menu').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  e.stopPropagation();
  if (b.dataset.ride && b.dataset.ride !== ride.mode) setRide(b.dataset.ride, true);
  else if (b.dataset.view) { view = VIEWS.indexOf(b.dataset.view); menuState(); }
  else if (b.dataset.music) { sound.init(); if ((b.dataset.music === '1') !== sound.musicOn) sound.toggleMusic(); menuState(); }
  else if (b.id === 'b-whistle') { sound.init(); ride.whistle(); }
  else if (b.id === 'm-close') openMenu(false);
  else if (b.id === 'm-track') $('m-track-file').click();
  else if (b.id === 'm-track-clear') { trackStore(null); sound.setTrack(null); trackLabel(null); }
});
// the cocoa song slot: an audio file from this device, kept on this device (IndexedDB), never in the build
function trackDB(mode, fn) {
  try {
    const rq = indexedDB.open('npe', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('files');
    rq.onsuccess = () => { try { fn(rq.result.transaction('files', mode).objectStore('files')); } catch (e) { /* (no storage here) */ } };
  } catch (e) { /* (no storage here) */ }
}
function trackStore(rec) { trackDB('readwrite', (s) => (rec ? s.put(rec, 'cocoa') : s.delete('cocoa'))); }
function trackLabel(name) {
  $('m-track-name').hidden = !name; $('m-track-name').textContent = name ? 'Playing in the cocoa scene: ' + name : '';
  $('m-track-clear').hidden = !name;
}
$('m-track-file').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const bytes = await f.arrayBuffer();
  sound.init(); await sound.setTrack(bytes);
  if (!sound.track) { trackLabel(null); caption("That file won't play here"); return; }
  trackStore({ name: f.name, bytes }); trackLabel(f.name);
});
trackDB('readonly', (s) => { const g = s.get('cocoa'); g.onsuccess = () => { if (g.result) { sound.setTrack(g.result.bytes); trackLabel(g.result.name); } }; });
// press and hold the rivet (0.7 s, a ring fills); a keyboard opens it at once
{
  const g = $('grownup');
  let t0 = null, raf = 0;
  const stop = () => { t0 = null; cancelAnimationFrame(raf); g.classList.remove('holding'); g.style.setProperty('--hold', 0); };
  const step = () => {
    if (t0 == null) return;
    const k = Math.min(1, (performance.now() - t0) / 700);
    g.style.setProperty('--hold', k);
    if (k >= 1) { stop(); openMenu(true); return; }
    raf = requestAnimationFrame(step);
  };
  g.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (!$('menu').hidden) { openMenu(false); return; } t0 = performance.now(); g.classList.add('holding'); raf = requestAnimationFrame(step); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) g.addEventListener(ev, stop);
  g.addEventListener('contextmenu', (e) => e.preventDefault());
  g.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); e.stopPropagation(); openMenu($('menu').hidden); } });
}

// the camera: the hero view, carried along the line with the train (a little ahead of it when it runs);
// it breathes a little so the planes slide past each other; narrow screens turn toward what matters;
// 'close' rides low beside the train
function placeCamera(t, dt, v) {
  const aspect = camera.aspect;
  const off = new THREE.Vector3(v.x, v.y, v.z || 0);
  const E = new THREE.Vector3(), EA = new THREE.Vector3();
  if (VIEWS[view] === 'stage') {
    const k = Math.max(0, Math.min(1, (16 / 9 - aspect) / (16 / 9 - 0.56)));
    const fw = stage.world(v.focus, 540, -150)[0];
    const half = (CAMZ + 200) * Math.tan((FOV * Math.PI) / 360) * aspect;
    const lo = stage.world(0, 540, -200)[0] + half * 0.92, hi = stage.world(1920, 540, -200)[0] - half * 0.92;
    let px = lo < hi ? Math.max(lo, Math.min(hi, fw)) * k : 0;
    if (v.focusT) {                       // turn so a point beyond the authored frame (the giant tree) is centred
      const cz = CAMZ + off.z, A = HERO_AIM.z + off.z - cz, B = v.focusT.z - cz;   // (the aim point moves back with the camera)
      const want = ((v.focusT.x - HERO_POS.x - off.x) * A - (HERO_AIM.x - HERO_POS.x) * B) / (0.7 * B + 0.3 * A);
      px = px + (want - px) * Math.min(1, v.focusT.k) * k;
    }
    const br = reduced ? 0 : 1;             // the breathing camera (off for reduced motion)
    E.set(px * 0.3 + br * Math.sin(t * 0.13) * 16, br * Math.sin(t * 0.09) * 7, 0);
    EA.set(px + br * Math.sin(t * 0.13) * 6, 0, 0);
  } else {                                // 'close': low beside the train, looking along it
    const lx = stage.world(926, 540, -110)[0];
    E.set(lx - 130 - HERO_POS.x, 36 - HERO_POS.y, 330 - HERO_POS.z);
    EA.set(lx + 120 - HERO_AIM.x, -55 - HERO_AIM.y, -160 - HERO_AIM.z);
  }
  const k = camInit ? Math.min(1, dt * 2.2) : 1;
  camInit = true;
  extra.lerp(E, k); extraAim.lerp(EA, k);
  if (v.cocoa) {                          // hot cocoa: in close on the coach's inside, the whole of it across the screen
    const c = v.cocoa, tn = Math.tan((FOV * Math.PI) / 360);
    const fit = aspect < 1 ? 0.45 : 0.56;  // (an upright phone crops the coach's ends, not the travellers)
    const dist = Math.min(CAMZ - c.z, Math.max((c.w * fit) / (tn * aspect), (c.h * 0.95) / tn));
    const D = new THREE.Vector3().subVectors(HERO_AIM, HERO_POS).normalize();
    const P = new THREE.Vector3(c.x, c.y, c.z).addScaledVector(D, -dist / -D.z);
    const want = P.sub(HERO_POS);
    off.lerp(want, c.k);
    extra.multiplyScalar(1 - c.k); extraAim.multiplyScalar(1 - c.k);
  }
  camera.position.copy(HERO_POS).add(off).add(extra);
  camera.lookAt(new THREE.Vector3().copy(HERO_AIM).add(off).add(extraAim));
  camera.fov = FOV; camera.updateProjectionMatrix();
  ride.stageFor(off.x, off.y, off.z);
  ride.snowfall(dt, off.x, off.y);
}

function tick(dt) {
  if (pokes) pokes.undo();                // (the pokes ride on top of each frame, then come off)
  if (dt > 0) ride.update(dt);
  placeCamera(ride.t, still ? 1 : Math.max(dt, 1e-3), ride.view(still ? 1 : dt));
  if (pokes) pokes.apply(Math.max(0, dt));
}

let last = performance.now(), lastState = null;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  tick(still ? 0 : dt);
  if (captionTimer > 0 && (captionTimer -= dt) <= 0) $('caption').classList.remove('show');
  label();
  if (ride.state !== lastState) {          // back at the town after the curtain: the next train's ticket
    if (ride.state === 'title' && loaded && !still) ticket.show();
    lastState = ride.state;
  }
  renderer.render(scene, camera);
  NPT.frames++;
  if (NPT.frames > 2 && artReady) NPT.ready = true;   // (tests and pictures: all the art is in)
  if (!still || NPT.frames < 4) requestAnimationFrame(frame);
}

// keep the screen awake while the show runs (a toddler watching shouldn't see it dim mid-ride)
let wake = null;
async function keepAwake() {
  try { if (!wake && navigator.wakeLock && document.visibilityState === 'visible') { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { wake = null; }
}
document.addEventListener('visibilitychange', () => { if (started && ride.state !== 'goodnight' && document.visibilityState === 'visible') keepAwake(); });
// the big button is there while there is a train to board
function label() {}                     // (no on-stage buttons: the ticket is the way in)

(async () => {
  $('title').querySelector('p').textContent = 'setting the stage\u2026';
  await stage.load();
  // the rest of the art comes in its own script after this one (theatre_art_late.js / art_b.js): its
  // pictures fill in the placeholders while the ticket is punched and the travellers board
  const late = new Promise((res) => { if (window.THEATRE.late) res(); else window.addEventListener('theatre-art', res, { once: true }); });
  const allArt = (stage.pending.size ? late.then(() => stage.more()) : Promise.resolve()).then(() => { artReady = true; });
  stage.build();
  ride.init();
  stage.finalize();
  scene.add(stage.root);
  pokes = new Pokes(stage, ride, sfx, camera, { reducedMotion: reduced });
  NPT.pokes = pokes;
  if (Q.get('blockout') === '1') allArt.then(() => blockout(scene, stage));   // the layout without its art (src/theatre/blockout.js)
  if (still) await allArt;                // pictures: everything in its place first
  const at = Q.get('at'), r = Q.get('r');
  if (at === 'arrived') ride.jump(0, 'arrived');
  else if (at === 'boarding') ride.jump(0, 'wait');
  else if (r != null) ride.jump(Number(r));
  if (Q.get('cocoa') != null) NPT.cocoaAt(Number(Q.get('cocoa')));   // pictures: a moment of the hot cocoa
  if (Q.get('fly') != null) NPT.flyAt(Number(Q.get('fly')));          // pictures: a moment of Santa's flight
  const t0 = Number(Q.get('t') || 0);
  for (let s = 0; s < t0; s += 1 / 30) tick(1 / 30);   // pictures: run the ride (and the camera) to time t
  menuState();
  loaded = true;
  $('title').querySelector('p').textContent = 'tap to punch your ticket';
  requestAnimationFrame(frame);
})();
