// Post-traitement : halo lumineux (bloom), tone mapping, étalonnage des couleurs, vignette, anticrénelage.
// Qualité « low » : rendu direct sans post-traitement (téléphones modestes).
import * as THREE from '../lib/three.module.min.js';
import { EffectComposer } from '../lib/postprocessing/EffectComposer.js';
import { RenderPass } from '../lib/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../lib/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../lib/postprocessing/OutputPass.js';
import { ShaderPass } from '../lib/postprocessing/ShaderPass.js';
import { FXAAShader } from '../lib/shaders/FXAAShader.js';

// Étalonnage appliqué après le tone mapping (espace sRGB) : contraste en S, saturation,
// ombres légèrement bleutées / hautes lumières chaudes, vignette.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uSat: { value: 1.12 }, uContrast: { value: 1.06 },
    uShadow: { value: new THREE.Color(0.93, 0.97, 1.06) }, uHigh: { value: new THREE.Color(1.05, 1.0, 0.93) },
    uVignette: { value: 0.32 }, uTint: { value: new THREE.Color(1, 1, 1) }, uHurt: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSat, uContrast, uVignette, uHurt; uniform vec3 uShadow, uHigh, uTint; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      c = (c - 0.5) * uContrast + 0.5;
      c *= mix(uShadow, uHigh, smoothstep(0.15, 0.85, l));
      c *= uTint;
      vec2 d = vUv - 0.5; float v = 1.0 - dot(d, d) * uVignette * 2.2;
      c *= v;
      c = mix(c, vec3(0.75, 0.05, 0.03), uHurt * smoothstep(0.15, 0.6, length(d)));
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

export function createPost(renderer, scene, camera, quality) {
  const maxPR = Math.min(window.devicePixelRatio, quality === 'high' ? 2 : quality === 'medium' ? 1.5 : 1.25);
  const minPR = Math.min(maxPR, quality === 'high' ? 1 : 0.75);
  let pr = maxPR;
  renderer.setPixelRatio(pr);
  const post = { quality, grade: GradeShader.uniforms, bloom: null, pixelRatio: () => pr };

  if (quality === 'low') {
    post.render = () => renderer.render(scene, camera);
    post.setSize = () => {};
  } else {
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: quality === 'high' ? 4 : 0 });
    const composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.55, 0.82);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    composer.addPass(new ShaderPass(GradeShader));
    let fxaa = null;
    if (quality !== 'high') { fxaa = new ShaderPass(FXAAShader); composer.addPass(fxaa); }
    post.bloom = bloom;
    post.render = () => composer.render();
    post.setSize = (w, h) => {
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      if (fxaa) fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
    };
  }

  // Résolution dynamique : baisse la définition si l'image saccade, la remonte quand ça va mieux
  let acc = 0, frames = 0, cool = 3;
  post.adapt = (dt) => {
    acc += dt; frames++; cool -= dt;
    if (acc < 1.5) return;
    const avg = acc / frames; acc = 0; frames = 0;
    if (cool > 0) return;
    let next = pr;
    if (avg > 1 / 38) next = Math.max(minPR, pr - 0.15);
    else if (avg < 1 / 55) next = Math.min(maxPR, pr + 0.1);
    if (Math.abs(next - pr) > 0.01) {
      pr = next; cool = 2;
      renderer.setPixelRatio(pr);
      const s = renderer.getSize(new THREE.Vector2());
      renderer.setSize(s.x, s.y, false);
      post.setSize(s.x, s.y);
    }
  };
  return post;
}

// Niveau de qualité : choix mémorisé, sinon déduit de l'appareil
export function detectQuality() {
  const url = new URLSearchParams(location.search).get('gfx');
  if (url) return url;
  try { const q = localStorage.getItem('echo-gfx'); if (q) return q; } catch (e) { /* stockage indisponible */ }
  const mobile = matchMedia('(pointer:coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  if (!mobile) return 'high';
  return cores >= 8 ? 'medium' : 'low';
}
