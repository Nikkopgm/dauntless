// Retouches de shaders sur les matériaux standard de three.js :
//  - vent : le feuillage instancié ondule (plus fort en hauteur)
//  - neige : le dessus des feuillages blanchit (sapins de la Sylve Givrée)
//  - liseré : contour lumineux sur les personnages, qui les détache du décor
import * as THREE from '../lib/three.module.min.js';

export const shared = {
  uTime: { value: 0 },
  uRimColor: { value: new THREE.Color(1, 0.85, 0.7) },
  uRimStrength: { value: 0.6 },
};

// amp : amplitude du vent, start : hauteur (mètres) où le mouvement commence
export function addWind(mat, { amp = 0.12, start = 1.0, snow = 0 } = {}) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uTime = shared.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec3 ip = vec3(0.0);
          #ifdef USE_INSTANCING
            ip = instanceMatrix[3].xyz;
          #endif
          float hgt = max(transformed.y - ${start.toFixed(2)}, 0.0);
          float ph = uTime * 1.6 + ip.x * 0.11 + ip.z * 0.07;
          float sway = sin(ph) * 0.6 + sin(ph * 2.3 + transformed.x) * 0.25;
          transformed.x += sway * hgt * ${amp.toFixed(3)};
          transformed.z += cos(ph * 0.8) * hgt * ${(amp * 0.6).toFixed(3)};
          transformed.y += sin(uTime * 3.0 + transformed.x * 2.0 + transformed.z * 2.0) * ${(amp * 0.15).toFixed(3)} * hgt;
        }`);
    if (snow > 0) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          varying float vSnowUp;`)
        .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
          vSnowUp = normalize(mat3(modelMatrix) * objectNormal).y;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying float vSnowUp;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 1.0), smoothstep(0.55, 0.95, vSnowUp) * ${snow.toFixed(2)});`);
    }
  };
  mat.customProgramCacheKey = () => `wind${amp}_${start}_${snow}`;
  return mat;
}

// Liseré lumineux (effet « rim light ») pour les héros, PNJ et monstres
export function addRim(mat, strength = 1) {
  if (mat.userData.rim) return mat;
  mat.userData.rim = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uRimColor = shared.uRimColor;
    sh.uniforms.uRimStrength = shared.uRimStrength;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uRimColor; uniform float uRimStrength;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float rim = 1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
          totalEmissiveRadiance += uRimColor * pow(rim, 3.0) * uRimStrength * ${strength.toFixed(2)};
        }`);
  };
  mat.customProgramCacheKey = () => `rim${strength}`;
  return mat;
}

// Applique le liseré à tous les matériaux d'un modèle
export function rimModel(root, strength = 1) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) if (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) addRim(m, strength);
  });
}
