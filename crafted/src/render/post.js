// The camera: the scene renders into a high-range buffer with depth, then
//   lens (depth of field: a disc blur sized by distance from the focus, like a macro lens),
//   bloom (only the little bulbs and glowing windows, restrained),
//   grade (exposure, a cool lift in the shadows, ACES, vignette, sRGB),
//   FXAA.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';

const vert = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const DOF = {
  uniforms: { tColor: { value: null }, tDepth: { value: null }, near: { value: 0.5 }, far: { value: 6000 }, focus: { value: 60 }, aperture: { value: 5 }, maxBlur: { value: 14 }, texel: { value: new THREE.Vector2() } },
  vertexShader: vert,
  fragmentShader: /* glsl */`
    uniform sampler2D tColor, tDepth; uniform float near, far, focus, aperture, maxBlur; uniform vec2 texel;
    varying vec2 vUv;
    float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
    float coc(float z){ return min(aperture * abs(z - focus) / max(z, 0.001), maxBlur); }
    void main(){
      float zc = lin(texture2D(tDepth, vUv).x), cc = coc(zc);
      vec3 acc = texture2D(tColor, vUv).rgb; float wsum = 1.0;
      const int N = 44;
      for (int i = 0; i < N; i++) {
        float t = (float(i) + 0.5) / float(N), r = sqrt(t) * maxBlur, a = float(i) * 2.39996;
        vec2 uv = vUv + vec2(cos(a), sin(a)) * r * texel;
        float zs = lin(texture2D(tDepth, uv).x), cs = coc(zs);
        // a sample counts if its own blur reaches this pixel; behind a sharp pixel it can't bleed in
        float reach = zs < zc ? cs : min(cs, cc);
        float w = clamp(reach - r + 1.0, 0.0, 1.0);
        acc += texture2D(tColor, uv).rgb * w; wsum += w;
      }
      gl_FragColor = vec4(acc / wsum, 1.0);
    }`,
};

const GRADE = {
  uniforms: { tColor: { value: null }, exposure: { value: 1.0 }, aspect: { value: 1.6 }, lift: { value: new THREE.Vector3(0.002, 0.003, 0.008) } },
  vertexShader: vert,
  fragmentShader: /* glsl */`
    uniform sampler2D tColor; uniform float exposure, aspect; uniform vec3 lift; varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    void main(){
      vec3 c = texture2D(tColor, vUv).rgb * exposure;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(c * vec3(0.95, 0.99, 1.06), c, smoothstep(0.02, 0.4, l)) + lift;  // cool the deepest shadows a little
      c = aces(c);
      vec2 q = (vUv - 0.5) * vec2(aspect, 1.0);
      c *= mix(0.7, 1.0, smoothstep(1.05, 0.3, length(q)));
      gl_FragColor = vec4(toSRGB(c), 1.0);
    }`,
};

export class Post {
  constructor(renderer, quality) {
    this.r = renderer;
    this.q = quality;
    this.dof = new THREE.ShaderMaterial({ ...DOF, uniforms: THREE.UniformsUtils.clone(DOF.uniforms), depthTest: false, depthWrite: false });
    this.grade = new THREE.ShaderMaterial({ ...GRADE, uniforms: THREE.UniformsUtils.clone(GRADE.uniforms), depthTest: false, depthWrite: false });
    this.fxaa = new THREE.ShaderMaterial({ ...FXAAShader, uniforms: THREE.UniformsUtils.clone(FXAAShader.uniforms), depthTest: false, depthWrite: false });
    this.quad = new FullScreenQuad(null);
    this.bloom = null;
  }

  setSize(w, h) {
    this.w = w; this.h = h;
    for (const rt of [this.rtScene, this.rtA, this.rtB, this.rtC]) rt && rt.dispose();
    this.rtC = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    if (this.ao) this.ao.setSize(w, h);
    const depth = new THREE.DepthTexture(w, h);
    depth.type = THREE.UnsignedIntType;
    this.rtScene = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthTexture: depth, depthBuffer: true });
    this.rtA = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    this.rtB = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
    if (!this.bloom) this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.42, 0.5, 1.6);
    this.bloom.setSize(w, h);
    this.dof.uniforms.texel.value.set(1 / w, 1 / h);
    this.fxaa.uniforms.resolution.value.set(1 / w, 1 / h);
    this.grade.uniforms.aspect.value = w / h;
  }

  render(scene, camera, { focus = 60, aperture = 5, exposure = 1 } = {}) {
    const r = this.r, scale = this.h / 1080;
    r.setRenderTarget(this.rtScene);
    r.render(scene, camera);
    let src = this.rtScene;
    if (!this.q.low) {
      if (!this.ao) {
        this.ao = new GTAOPass(scene, camera, this.w, this.h);
        this.ao.updateGtaoMaterial({ radius: 2.6, distanceExponent: 1.6, thickness: 3, scale: 1.25, samples: 16 });
        this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
        this.ao.blendIntensity = 1.0;
      }
      this.ao.camera = camera;
      this.ao.render(r, this.rtC, this.rtScene);
      src = this.rtC;
    }
    if (!this.q.noDof && aperture > 0) {
      const u = this.dof.uniforms;
      u.tColor.value = src.texture; u.tDepth.value = this.rtScene.depthTexture;
      u.near.value = camera.near; u.far.value = camera.far; u.focus.value = focus;
      u.aperture.value = aperture * scale; u.maxBlur.value = Math.max(2, 15 * scale);
      this.quad.material = this.dof; r.setRenderTarget(this.rtA); this.quad.render(r);
      src = this.rtA;
    }
    if (!this.q.noBloom) this.bloom.render(r, null, src, 0, false);
    this.grade.uniforms.tColor.value = src.texture;
    this.grade.uniforms.exposure.value = exposure;
    this.quad.material = this.grade; r.setRenderTarget(this.rtB); this.quad.render(r);
    this.fxaa.uniforms.tDiffuse.value = this.rtB.texture;
    this.quad.material = this.fxaa; r.setRenderTarget(null); this.quad.render(r);
  }
}
