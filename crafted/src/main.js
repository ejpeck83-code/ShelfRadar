// North Pole Express, the crafted diorama. Boots the set, runs the ride, takes the pictures.
// Controls: Space / Enter / tap = board the train; C = camera (director, cab, chase, nose);
// W = whistle; M = music on/off.
// URL hooks for screenshots: ?r=<x> jump along the line, ?view=<0..3>, ?still=1 (time stops),
// ?t=<s> animation time, ?seed=<n>, ?q=low (cheaper), ?hud=0.
import * as THREE from 'three';
import { textures } from './craft/textures.js';
import { Lighting } from './render/lighting.js';
import { Post } from './render/post.js';
import { Backdrop } from './world/backdrop.js';
import { World, DEPART, ARRIVE } from './world/world.js';
import { R, railTop, actAt, lateralAt } from './world/route.js';
import { BED } from './world/terrain.js';
import { Train, CARS } from './train/train.js';
import { Steam, Snow } from './fx/fx.js';
import { People } from './characters/people.js';
import { Sim } from './game/sim.js';
import { Director, VIEWS } from './game/director.js';
import { Sound } from './audio/audio.js';
import { smoothstep } from './rng.js';
import { loadAssets, instanceOf, ASSETS, FIRST, LATER, NAMES } from './assets/loadAssets.js';

const Q = new URLSearchParams(location.search);
const quality = { low: Q.get('q') === 'low' };
quality.noDof = quality.low || Q.get('dof') === '0';
const still = Q.get('still') === '1';
const $ = (id) => document.getElementById(id);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: still });
renderer.info.autoReset = false;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;               // soft, like a big softbox
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.low ? 1 : Number(Q.get('pr') || 1.5)));
$('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0e1729');
scene.fog = new THREE.FogExp2('#17233a', 0.00038);
const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 6000);

textures();
const lighting = new Lighting(scene, renderer, quality);
const backdrop = new Backdrop(scene, lighting.moonDir);
const world = new World(scene, lighting);
world.low = quality.low;
const train = new Train(scene);
train.last = train.cars[train.cars.length - 1].obj;
lighting.add(train.lights);
const steam = new Steam(scene);
const snow = new Snow(scene, quality.low ? 360 : 720);
const people = new People(scene, lighting);
const sound = new Sound();
const director = new Director(camera);
const post = new Post(renderer, quality);

// ---------- story events: sound, captions ----------
const CAPTIONS = { depart: 'All aboard!', climb: 'The long climb', summit: 'The summit', 'over-the-edge': 'Over the edge!', ice: 'Frozen lake', 'back-on-the-rails': 'Back on the rails', tundra: 'Under the northern lights', 'north-pole': 'The North Pole', arrived: 'North Pole!' };
let caption = { text: '', t: 0 };
function onEvent(name) {
  if (CAPTIONS[name]) caption = { text: CAPTIONS[name], t: 0 };
  switch (name) {
    case 'boarding': sound.init(); break;
    case 'bell': case 'arrival-bell': sound.bell(); break;
    case 'whistle': case 'summit': case 'north-pole': sound.whistle(true); break;
    case 'back-on-the-rails': sound.whistle(false); break;
    case 'brakes': sound.squeal(); break;
    case 'arrived': sound.hiss(); steamHiss = 1.2; break;
    case 'restart': setupJourney(); break;
  }
}
const sim = new Sim(onEvent);
let steamHiss = 0;

function setupJourney() {
  world.reset();
  people.clear();
  people.station(0, railTop(0) - BED + 2.2, DEPART.z + 0.4);
  people.northPole(ARRIVE.x + 74, railTop(ARRIVE.x) - BED + 2.2, ARRIVE.z + 0.4);   // at the end of the platform, by the tree
  steam.puffs.length = 0;
}

// ---------- screenshot / debug hooks ----------
if (Q.get('seed')) sim.start(Number(Q.get('seed')));
setupJourney();
if (Q.get('r')) sim.jump(Number(Q.get('r')));
if (Q.get('view')) director.setView(Number(Q.get('view')));
if (Q.get('shot')) director.override = Q.get('shot');
if (Q.get('cam')) director.camOverride = Q.get('cam').split(',').map(Number);
if (Q.get('state') === 'arrived') { sim.jump(R.STOP); sim.v = 0; sim.state = 'arrived'; sim.t = 6; }
let t = Number(Q.get('t') || 0);
const NP = (window.NP = { ready: false, frames: 0, sim, director, world, train, jump(r) { sim.jump(r); world.update(r, 99); }, info: () => ({ r: sim.r, chunks: world.chunks.size, tris: renderer.info.render.triangles, calls: renderer.info.render.calls, lights: lighting.practicals.size, geos: renderer.info.memory.geometries }) });

// ---------- input ----------
function board() { sound.init(); if (sim.board()) $('title').classList.add('gone'); }
function cycleView() { director.setView((director.view + 1) % VIEWS.length); showTag(VIEWS[director.view]); }
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); board(); }
  else if (e.code === 'KeyC') cycleView();
  else if (e.code === 'KeyW') { sound.init(); sound.whistle(sim.state !== 'run'); }
  else if (e.code === 'KeyM') { sound.init(); sound.toggleMusic(); showTag(sound.musicOn ? 'Music on' : 'Music off'); }
});
$('stage').addEventListener('pointerup', () => { if (sim.state === 'title') board(); });
$('btn-board').addEventListener('click', board);
$('btn-cam').addEventListener('click', (e) => { e.stopPropagation(); cycleView(); });
$('btn-whistle').addEventListener('click', (e) => { e.stopPropagation(); sound.init(); sound.whistle(sim.state !== 'run'); });
let tagTimer = 0;
function showTag(text) { $('tag').textContent = text; $('tag').classList.add('show'); tagTimer = 2.2; }

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const pr = renderer.getPixelRatio();
  post.setSize(Math.round(w * pr), Math.round(h * pr));
}
window.addEventListener('resize', resize);
resize();
if (Q.get('hud') === '0') document.body.classList.add('nohud');

// ---------- the frame ----------
const chimney = new THREE.Vector3(), fwd = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
let lastChuff = 0, lastClick = 0, idle = 0, lazy = 0, letter = 0;
world.update(R.START, 99);
let last = performance.now();
if (still) { train.update(sim.path, sim.dist, t, sim.v); scene.updateMatrixWorld(); steam.prewarm(train.worldOf(train.chimneyLocal), new THREE.Vector3(1, 0, 0).applyQuaternion(train.loco.quaternion), sim.v, sim.v > 0.5); }

function frame(now) {
  const dt = still ? 1 / 60 : Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!still) {
    t += dt;
    const n = Math.ceil(dt / (1 / 60));
    for (let i = 0; i < n; i++) sim.step(dt / n);
    if (sim.state === 'title') { idle += dt; if (idle > 30) board(); } else idle = 0;
  }
  train.update(sim.path, sim.dist, t, sim.v);
  scene.updateMatrixWorld();
  // steam: a puff of cotton from the chimney with every chuff (four per turn of the drivers)
  train.worldOf(train.chimneyLocal, chimney);
  fwd.set(1, 0, 0).applyQuaternion(train.loco.quaternion);
  const chuffs = Math.floor(sim.dist / 3.3);
  if (sim.v > 0.5 && chuffs !== lastChuff) {
    lastChuff = chuffs;
    const labour = sim.r > R.CLIMB && sim.r < R.EDGE ? 1.3 : 1;
    for (let k = 0; k < 2; k++) steam.emit(chimney.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.2, k * 0.8, (Math.random() - 0.5) * 1.2)), fwd.clone().multiplyScalar(-1.5 - Math.random() * 2).addScaledVector(up, 6 + sim.v * 0.14 * labour + Math.random() * 3).add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3)), (0.8 + Math.random() * 0.5) * (0.9 + 0.25 * labour), 3.2 + Math.random() * 1.4);
    if (!still) sound.chuff(Math.min(1, 0.45 + labour * 0.35));
  } else if (sim.v <= 0.5) {
    lazy -= dt;
    if (lazy <= 0) { lazy = 0.8 + Math.random() * 0.5; steam.emit(chimney, new THREE.Vector3((Math.random() - 0.5) * 1.5, 4.5, (Math.random() - 0.5) * 1.5), 0.85, 4.2); }
  }
  if (steamHiss > 0) {
    steamHiss -= dt;
    for (const s of [-1, 1]) { const p = train.worldOf(new THREE.Vector3(8, 1.6, s * 4.4)); steam.emit(p, new THREE.Vector3(fwd.x * 2, 1.5, s * 6), 0.7, 1.6); }
  }
  const clicks = Math.floor(sim.dist / 26);
  if (clicks !== lastClick) { lastClick = clicks; if (!still && sim.v > 2 && (sim.r < R.BOTTOM || sim.r > R.ICE_END)) sound.click(); }
  steam.update(dt);
  world.update(camera.position.x, NP.ready ? 1 : 99);
  world.animate(t);
  const out = director.update(dt, t, sim, train);
  const act = actAt(sim.r);
  backdrop.update(camera, t, smoothstep(R.BOTTOM, R.TUNDRA + 100, sim.r) * (1 - smoothstep(R.CITY - 100, R.CITY + 200, sim.r)));
  snow.update(dt, t, camera, 1);
  const boarding = sim.state === 'wait' ? 'boarding' : sim.state === 'title' ? 'title' : sim.r > R.CITY ? (sim.state === 'arrived' ? 'arrived' : 'gone') : 'gone';
  people.update(t, dt, boarding, sim.state === 'wait' ? sim.t / 5.3 : 0, 46);
  const focusPt = train.loco.position.clone().lerp(camera.position, 0.25);
  lighting.update(focusPt, t, dt);
  // the score ducks for the station, the summit to the ice, the arrival (as on the buzzer)
  const action = sim.state === 'wait' || (sim.state === 'run' && (sim.r < R.START + 35 || sim.r > R.STOP - 45)) || (sim.r > R.CREST - 70 && sim.r < R.ICE_END + 30) || (sim.state === 'arrived' && sim.t < 5);
  sound.duck(action);
  sound.setWind(sim.r > R.EDGE && sim.r < R.BOTTOM ? Math.min(1, sim.v / 30) : sim.r > R.BOTTOM && sim.r < R.ICE_END ? 0.25 : 0);
  // letterbox, captions, fades
  letter += ((out.letterbox ? 1 : 0) - letter) * Math.min(1, dt * 3);
  document.body.style.setProperty('--letter', (letter * 9).toFixed(2) + 'vh');
  caption.t += dt;
  $('caption').textContent = caption.text;
  $('caption').classList.toggle('show', caption.text !== '' && caption.t < 3.2);
  if (tagTimer > 0 && (tagTimer -= dt) <= 0) $('tag').classList.remove('show');
  $('fade').style.opacity = sim.state === 'fade' ? Math.min(1, sim.t / 1.2) : sim.state === 'title' && sim.t < 1.5 && sim.seed > 1 ? 1 - sim.t / 1.5 : 0;
  if (sim.state === 'title') $('title').classList.remove('gone');
  renderer.info.reset();
  post.render(scene, camera, { focus: out.focus, aperture: out.aperture, exposure: 1.2 });
  NP.frames++;
  if (NP.frames > 2) NP.ready = true;
  requestAnimationFrame(frame);
}
// the authored models (assets/models) load before the first frame; if they can't load, the
// procedural stand-ins stay and the ride still runs
// ?assets=0: the procedural v2 set. Stills that jump down the line (?r, ?state, ?cam) load everything
// first; a normal start loads the North Pole's models in the background once the ride is up.
const eager = Q.has('r') || Q.has('state') || Q.has('cam');
const noAssets = Q.get('assets') === '0';
(noAssets ? Promise.resolve() : loadAssets(eager ? NAMES : FIRST)).then(() => {
  train.adoptLoco(instanceOf('locomotive'));
  train.adoptCars('tender', () => instanceOf('tender'));
  train.adoptCars('coach', () => instanceOf('coach'));
  world.useAssets();
  setupJourney();                                  // sections and people rebuild with the models from here on
  NP.assets = Object.keys(ASSETS);                 // which models loaded (screenshot tools check this)
  requestAnimationFrame(frame);
  if (!noAssets && !eager) loadAssets(LATER).then(() => { world.useAssets(); NP.assets = Object.keys(ASSETS); });
});
void CARS; void lateralAt;
