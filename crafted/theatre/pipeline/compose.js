// The art-direction frame. Every piece is its own card at its own depth, authored on the 1920x1080
// frame of a straight-on reference camera; the frame is shot from a camera a little above and to the
// left, so the gaps between the planes open up and each card shows its thickness.
//   - art pieces: the artwork lit by a raking key light (upper left), relief taken from the artwork
//     itself, so felt fibres, corrugation, glitter and brush strokes catch the light
//   - thickness: each card is a stack of darkened copies behind it (its cut edge)
//   - folds: a few real 3D surfaces (the platform deck, the station's side wall and roof end)
//   - haze: far planes sink a little into the night air
// ?cam=hero|left|right
import * as THREE from 'three';

const W = 1920, H = 1080, FOV = 30, CAMZ = 800;
const Q = new URLSearchParams(location.search);
const view = Q.get('cam') || 'hero';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#05070f');
const camera = new THREE.PerspectiveCamera(FOV, W / H, 1, 5000);
const TAN = Math.tan((FOV * Math.PI) / 360);

// The hero camera: a little above and to the left, aimed at the middle of the stage. Every piece is
// placed by casting its authored frame position out from this camera onto the piece's own depth, so
// the hero frame keeps the authored composition while the cards really stand at different depths.
const HERO = new THREE.PerspectiveCamera(FOV, W / H, 1, 5000);
HERO.position.set(-160, 100, CAMZ);
HERO.lookAt(0, 0, -200);
HERO.updateMatrixWorld(true);
const _v = new THREE.Vector3();
function world(px, py, z) {
  _v.set((px / W) * 2 - 1, 1 - (py / H) * 2, 0.5).unproject(HERO).sub(HERO.position).normalize();
  const t = (z - HERO.position.z) / _v.z;
  return [HERO.position.x + _v.x * t, HERO.position.y + _v.y * t];
}
function place(rect, z) {
  const mx = (rect[0] + rect[2]) / 2, my = (rect[1] + rect[3]) / 2;
  const x0 = world(rect[0], my, z)[0], x1 = world(rect[2], my, z)[0];
  const y0 = world(mx, rect[1], z)[1], y1 = world(mx, rect[3], z)[1];
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y0 - y1 };
}
let DECK = null;                          // world height of the platform deck (pieces with stand: true sit on it)

const KEY = new THREE.Vector3(-0.55, 0.62, 0.56).normalize();
const HAZE = new THREE.Color().setRGB(0.15, 0.2, 0.36, THREE.SRGBColorSpace);
const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = `
uniform sampler2D map; uniform vec3 tint; uniform float opacity, relief, haze, shadeMul; uniform vec3 hazeColor, lightDir;
varying vec2 vUv;
float ht(vec2 uv){ vec4 c = texture2D(map, uv); return dot(c.rgb, vec3(0.299, 0.587, 0.114)) * c.a; }
void main(){
  vec2 dx = dFdx(vUv) * 1.6, dy = dFdy(vUv) * 1.6;
  vec4 c = texture2D(map, vUv);
  float gx = ht(vUv + dx) - ht(vUv - dx);
  float gy = ht(vUv + dy) - ht(vUv - dy);
  if (c.a < 0.004) discard;
  vec3 n = normalize(vec3(-gx * relief * 3.4, -gy * relief * 3.4, 1.0));
  float s = clamp(dot(n, lightDir) / lightDir.z, 0.66, 1.34);
  vec3 col = c.rgb * tint * s * shadeMul;
  col = mix(col, hazeColor, haze);
  gl_FragColor = linearToOutputTexel(vec4(col, c.a * opacity));
}`;

function lin(t) { return new THREE.Color().setRGB(t[0], t[1], t[2], THREE.SRGBColorSpace); }

// how each kind of piece is made: relief strength, card thickness (world units)
function look(L) {
  const n = L.name;
  let relief = 0.45, thick = 0;
  if (/sky/.test(n)) relief = 0.2;
  else if (/star/.test(n)) { relief = 0.75; thick = 2.5; }
  else if (/mountains|village|L05_trees|snow_far|snow_mid/.test(n)) { relief = 0.45; thick = 5; }
  else if (/L06_station/.test(n)) { relief = 0.5; thick = 4; }
  else if (/loco|coach/.test(n)) { relief = 0.5; thick = 8; }
  else if (/L08p_/.test(n)) { relief = 0.35; thick = 4.5; }
  else if (/L08q_/.test(n)) { relief = 0.5; thick = 4.5; }
  else if (/steam/.test(n)) { relief = 0.3; thick = 0; }
  else if (/felt_ground/.test(n)) { relief = 0.45; thick = 0; }
  else if (/snow_/.test(n)) { relief = 0.5; thick = 7; }
  else if (/fence|bench/.test(n)) { relief = 0.55; thick = 6; }
  else if (/fg_tree/.test(n)) { relief = 0.6; thick = 10; }
  else if (/platform|track|deck|side|roofside/.test(n)) relief = 0.55;
  const haze = /sky|star/.test(n) ? 0 : Math.max(0, Math.min(0.24, (-L.z - 260) / 1700));
  return { relief, thick, haze };
}

function artMaterial(tex, L, lk, shadeMul = 1) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: tex }, tint: { value: lin(L.tint) }, opacity: { value: L.opacity ?? 1 }, relief: { value: lk.relief },
      haze: { value: lk.haze }, hazeColor: { value: HAZE }, lightDir: { value: KEY }, shadeMul: { value: shadeMul },
    },
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

const layout = window.LAYOUT, images = window.IMAGES;
const deckL = layout.layers.find((l) => l.floor);
const BLOB = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
function deckY() { return world(deckL.x0, deckL.y, deckL.zf)[1]; }
const loader = new THREE.TextureLoader();
const items = [];                         // [sortKey, mesh]
let pending = layout.layers.length;
for (const L of layout.layers) {
  loader.load(images[L.img], (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const lk = look(L);
    if (L.floor) {                        // a horizontal surface: from the front lip (zf) back to zb
      const [x0, y] = world(L.x0, L.y, L.zf), [x1] = world(L.x1, L.y, L.zf);
      DECK = y;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, L.zf - L.zb), artMaterial(tex, L, lk, 1.08));
      m.rotation.x = -Math.PI / 2;
      m.position.set((x0 + x1) / 2, y, (L.zf + L.zb) / 2);
      items.push([L.z, m]);
    } else if (L.fold) {                  // a vertical side surface going back from the front edge x
      const [x, y0] = world(L.x, L.y0, L.zf);
      const y1 = L.toDeck ? deckY(L) : world(L.x, L.y1, L.zf)[1];
      const m = new THREE.Mesh(new THREE.PlaneGeometry(L.zf - L.zb, y0 - y1), artMaterial(tex, L, lk, 0.92));
      m.rotation.y = -Math.PI / 2;
      m.position.set(x, (y0 + y1) / 2, (L.zf + L.zb) / 2);
      items.push([L.z, m]);
    } else {
      const p = place(L.rect, L.z);
      if (L.stand) {                      // stand it on the deck (lift: frame px above it, e.g. a stacked present)
        const lift = L.lift ? world(0, 540, L.z)[1] - world(0, 540 + L.lift, L.z)[1] : 0;
        p.cy = deckY(L) + lift + p.h / 2;
      }
      const geo = new THREE.PlaneGeometry(p.w, p.h);
      if (L.stand && !L.lift) {           // a soft contact shadow on the deck where it stands
        const cs = new THREE.Mesh(new THREE.PlaneGeometry(p.w * 0.95, 16), new THREE.MeshBasicMaterial({ map: BLOB, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false }));
        cs.rotation.x = -Math.PI / 2;
        cs.position.set(p.cx + 2, deckY(L) + 0.2, L.z - 2);
        items.push([L.z - 0.5, cs]);
      }
      let mat;
      if (L.shadow || L.add) {
        mat = new THREE.MeshBasicMaterial({
          map: tex, transparent: true, depthWrite: false, color: lin(L.tint), opacity: L.opacity ?? 1,
          blending: L.add ? THREE.AdditiveBlending : THREE.NormalBlending,
        });
      } else mat = artMaterial(tex, L, lk);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(p.cx, p.cy, L.z);
      items.push([L.z, m]);
      if (!L.shadow && !L.add && lk.thick > 0) {
        // the card's thickness: darkened copies stacked behind it, its cut edge
        const k = Math.max(3, Math.ceil(lk.thick / 0.9));
        const edge = lin(L.tint).multiplyScalar(0.4);
        const em = new THREE.MeshBasicMaterial({ map: tex, color: edge, transparent: true, depthWrite: false, alphaTest: 0.35 });
        for (let i = 1; i <= k; i++) {
          const c = new THREE.Mesh(geo, em);
          c.position.set(p.cx, p.cy, L.z - (lk.thick * i) / k);
          items.push([L.z - 1e-4 * i, c]);
        }
      }
    }
    if (--pending === 0) go();
  });
}

// a warm pool of light spilling onto the platform and the near snow
function pool(rect, z, color, opacity) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  const p = place(rect, z);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h), new THREE.MeshBasicMaterial({ map: t, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.set(p.cx, p.cy, z);
  items.push([1000, m]);
}

function go() {
  pool([1000, 640, 1980, 1060], -100, new THREE.Color('#ffb060'), 0.2);
  pool([600, 560, 1250, 980], -105, new THREE.Color('#ffd38a'), 0.12);       // the headlamp's spill
  pool([1400, 520, 1660, 860], -150, new THREE.Color('#ffc070'), 0.16);      // the lamp post's lantern
  items.sort((a, b) => a[0] - b[0]);
  items.forEach(([, m], i) => { m.renderOrder = i; scene.add(m); });
  // hero: the placing camera. left / right: the same camera moved 150 along x (parallax check)
  const dx = { hero: 0, left: -150, right: 150 }[view] || 0;
  camera.position.copy(HERO.position).add(new THREE.Vector3(dx, 0, 0));
  camera.lookAt(dx * 0.4, 0, -200);
  if (view === 'oblique') {               // from the wings: the cards standing at their depths
    camera.fov = 42; camera.updateProjectionMatrix();
    camera.position.set(-1050, 380, 420);
    camera.lookAt(40, -60, -420);
  }
  renderer.render(scene, camera);
  window.DONE = true;
}
