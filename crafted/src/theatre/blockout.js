// Blockout (?blockout=1): the stage with its art taken off. Every card is drawn as a flat silhouette so
// the layout reads on its own: what stands on what, what's in front of what, and where a piece floats or
// sinks. A debug view, for checking a set before (or after) the art goes on.
//   teal     the floors: the stage floor and the platform decks
//   orange   pieces standing on a deck (stand)
//   yellow   pieces standing on the stage floor (moved onto it by stage.heights())
//   magenta  contact shadows: where a standing piece's feet are
//   grey     everything else, lighter the nearer it is
// Cut edges, cast shadows, glows, steam and falling snow are left out.
import * as THREE from 'three';

const FRAG = `
uniform sampler2D map; uniform float opacity; uniform vec3 boCol; varying vec2 vUv;
void main(){
  float a = texture2D(map, vUv).a * opacity;
  if (a < 0.5) discard;
  gl_FragColor = vec4(boCol * (a < 0.8 ? 0.55 : 1.0), 1.0);   // (a darker rim: neighbours of one colour stay apart)
}`;
const C = { floor: 0x2bb3a0, stand: 0xff8a2a, ground: 0xf2d23c, contact: 0xff2bd6 };
const grey = (z) => { const t = THREE.MathUtils.clamp((z + 700) / 900, 0, 1); return new THREE.Color().setScalar(0.18 + 0.62 * t); };

export function blockout(scene, stage) {
  scene.background = new THREE.Color(0x15171d);
  const off = (m) => { m.material.colorWrite = false; m.material.depthWrite = false; };
  scene.traverse((m) => {
    if (m.isPoints || m.isSprite || m.isInstancedMesh) { if (m.material) off(m); return; }
    if (!m.isMesh || !m.material) return;
    const mat = m.material, L = m.userData.L;
    if (m.userData.floor || m.userData.deck) {                    // the floors: flat teal
      if (mat.isShaderMaterial) { mat.fragmentShader = FRAG; mat.uniforms.boCol = { value: new THREE.Color(C.floor) }; mat.uniforms.map.value = whiteTex(); }
      else { mat.map = null; mat.color.set(C.floor); }
      mat.needsUpdate = true; return;
    }
    if (m.userData.contact) { mat.color.set(C.contact); mat.opacity = 1; mat.needsUpdate = true; return; }
    if (!L || L.shadow || L.add || !mat.isShaderMaterial || !mat.uniforms.map) { off(m); return; }
    let root = L; while (root.parent && stage.nodes.get(root.parent)) root = stage.nodes.get(root.parent).L;
    const col = stage.faces && stage.faces.has(root.name) ? new THREE.Color(C.floor) : root.stand ? new THREE.Color(C.stand) : stage.lift.has(root.name) || stage.lift.has(L.name) ? new THREE.Color(C.ground) : grey(L.z);
    mat.fragmentShader = FRAG; mat.uniforms.boCol = { value: col }; mat.needsUpdate = true;
  });
  const key = document.createElement('div');
  key.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:50;font:12px/1.5 system-ui,sans-serif;color:#dde;background:rgba(10,12,18,.8);padding:8px 10px;border-radius:6px;pointer-events:none';
  key.innerHTML = [['floor / deck', C.floor], ['on a deck', C.stand], ['on the floor', C.ground], ['contact shadow', C.contact], ['other (lighter = nearer)', 0x9aa0a8]]
    .map(([t, c]) => `<div><span style="display:inline-block;width:10px;height:10px;margin-right:6px;background:#${c.toString(16).padStart(6, '0')}"></span>${t}</div>`).join('');
  document.body.appendChild(key);
}

let white = null;
function whiteTex() {
  if (!white) { white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true; }
  return white;
}
