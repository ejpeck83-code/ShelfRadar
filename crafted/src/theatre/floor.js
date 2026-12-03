// The stage floor: snow at rail height behind the line, from just behind the track back to the far
// drifts, following the line up and down the way the rows do (fy: a little less of the line's rise
// the farther back). Every piece behind the track stands on it. It's drawn first and writes depth, so
// whatever a piece has below its own ground line (a trunk cut square, a flat's bottom edge) is hidden
// by the floor in front of it, wherever the camera goes, and a gap between two flats shows snow
// instead of the bare backdrop. It stops where the ground does: the creeks' gorges, the drop and the
// lake. (The ground line the pieces were laid out on: theatre/pipeline ground().)
import * as THREE from 'three';
import { GROUND, GROUND_Z } from './stage.js';

const [Z0, Z1] = GROUND_Z, NX = 240, NZ = 10;
// how much of the line's rise the ground takes at each depth: the rows' own fy (pipeline), between them a line
const FY = [[-470, 0.85], [-420, 0.85], [-392, 0.88], [-350, 0.9], [-300, 0.95], [-236, 0.97], [-128, 1]];
const fyAt = (z) => { for (let i = 1; i < FY.length; i++) if (z <= FY[i][0]) { const [a, fa] = FY[i - 1], [b, fb] = FY[i]; return fa + ((z - a) / (b - a)) * (fb - fa); } return 1; };
// the skirt under the track: a felt bank standing just behind the rails, from the ballast down out of
// sight, so nothing far back shows under the line where the near drifts dip
const SKIRT_Z = -115.5, SKIRT_TOP = 10, SKIRT_DEPTH = 700;   // frame px below the rail, and how far down

// felt: a soft, fibrous white, a touch uneven (tinted for the night by the material's colour)
function feltTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#e9ecf6'; g.fillRect(0, 0, 256, 256);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2600; i++) {               // fibres
    const x = rnd() * 256, y = rnd() * 256, a = rnd() * Math.PI, l = 3 + rnd() * 9;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(150,160,200,0.16)';
    g.lineWidth = 0.6 + rnd() * 0.8;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  for (let i = 0; i < 40; i++) {                 // soft lumps
    const x = rnd() * 256, y = rnd() * 256, r = 12 + rnd() * 30;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rnd() < 0.5 ? 'rgba(255,255,255,0.25)' : 'rgba(120,130,180,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export class Floor {
  // gaps: route cm [from, to, zKeep]: no floor there nearer than zKeep (the ground cut away near the
  // line; a creek's gorge is a trough in front of its far wall, the forest goes on behind it)
  constructor(ride, st, gaps, tint = '#7c84b4') {
    this.ride = ride; this.st = st; this.gaps = gaps;
    this.zs = Array.from({ length: NZ + 1 }, (_, j) => Z0 + ((Z1 - Z0) * j) / NZ);
    this.base = this.zs.map((z) => st.world(960, GROUND(z), z)[1]);     // the ground's world height at each depth (the hero view)
    this.fy = this.zs.map(fyAt);
    this.skirt = [st.world(960, GROUND(SKIRT_Z) + SKIRT_TOP, SKIRT_Z)[1], st.world(960, GROUND(SKIRT_Z) + SKIRT_DEPTH, SKIRT_Z)[1]];
    const n = (NX + 1) * (NZ + 1 + 2);              // the floor's grid, then the skirt's two rows
    this.pos = new Float32Array(n * 3); this.uv = new Float32Array(n * 2);
    this.idx = new Uint32Array(NX * (NZ + 1) * 6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(new THREE.BufferAttribute(this.idx, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = geo;
    const mat = new THREE.MeshBasicMaterial({ map: feltTexture(), color: new THREE.Color(tint), depthWrite: true, depthTest: true, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.renderOrder = -1e6; this.mesh.frustumCulled = false;
    this.mesh.userData.floor = true;
    st.root.add(this.mesh);
    const [xa] = st.world(-3200, 540, Z0), [xb] = st.world(1920 + 3200, 540, Z0);
    this.xa = xa; this.xb = xb;
    this.lastCx = null;
  }

  // the floor's height (world) at world x and depth z, or null where there is none (a gap, out of range)
  heightAt(x, z) {
    const zs = this.zs;
    if (z < zs[0] || z > zs[zs.length - 1]) return null;
    const r = this.ride.rAt(x);
    if (this.gaps.some(([a, b, zk = -Infinity]) => r > a && r < b && z > zk)) return null;
    let j = 0; while (j < zs.length - 2 && z > zs[j + 1]) j++;
    const t = (z - zs[j]) / (zs[j + 1] - zs[j]);
    return this.base[j] + t * (this.base[j + 1] - this.base[j]) + (this.fy[j] + t * (this.fy[j + 1] - this.fy[j])) * this.st.pathY(x);
  }

  // the camera is at cx (from the hero view): lay the floor out under the view
  update(cx) {
    if (this.lastCx !== null && Math.abs(cx - this.lastCx) < 1e-3 && !this.dirty) return;
    this.lastCx = cx;
    const st = this.st, P = this.pos, U = this.uv, W = NZ + 1;
    const on = new Uint8Array((NX + 1) * W);
    for (let i = 0; i <= NX; i++) {
      const x = cx + this.xa + ((this.xb - this.xa) * i) / NX, r = this.ride.rAt(x), py = st.pathY(x);
      for (let j = 0; j <= NZ; j++) {
        const k = i * W + j;
        on[k] = this.gaps.some(([a, b, zk = -Infinity]) => r > a && r < b && this.zs[j] > zk) ? 0 : 1;
        P[k * 3] = x; P[k * 3 + 1] = this.base[j] + this.fy[j] * py; P[k * 3 + 2] = this.zs[j];
        U[k * 2] = x / 260; U[k * 2 + 1] = this.zs[j] / 90;
      }
    }
    let m = 0;
    for (let i = 0; i < NX; i++) {
      for (let j = 0; j < NZ; j++) {
        const a = i * W + j, b = a + W;
        if (!on[a] || !on[b] || !on[a + 1] || !on[b + 1]) continue;
        this.idx[m++] = a; this.idx[m++] = b; this.idx[m++] = a + 1;
        this.idx[m++] = b; this.idx[m++] = b + 1; this.idx[m++] = a + 1;
      }
    }
    // the skirt: where the ground is there right up to the line
    const S0 = (NX + 1) * W;
    for (let i = 0; i <= NX; i++) {
      const x = P[i * W * 3], py = st.pathY(x);
      for (let j = 0; j < 2; j++) {
        const k = S0 + i * 2 + j;
        P[k * 3] = x; P[k * 3 + 1] = this.skirt[j] + py; P[k * 3 + 2] = SKIRT_Z;
        U[k * 2] = x / 260; U[k * 2 + 1] = j * 6;
      }
    }
    for (let i = 0; i < NX; i++) {
      if (!on[i * W + NZ] || !on[(i + 1) * W + NZ]) continue;
      const a = S0 + i * 2, b = a + 2;
      this.idx[m++] = a; this.idx[m++] = b; this.idx[m++] = a + 1;
      this.idx[m++] = b; this.idx[m++] = b + 1; this.idx[m++] = a + 1;
    }
    this.geo.setDrawRange(0, m);
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.uv.needsUpdate = true; this.geo.index.needsUpdate = true;
  }
}
