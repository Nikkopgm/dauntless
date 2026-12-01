// Eau stylisée : vagues, couleur selon la profondeur, écume animée sur les berges,
// reflet du ciel (Fresnel) et reflet du soleil.
import * as THREE from '../lib/three.module.min.js';

export function createWater({ terrainMap, WATER, WORLD, quality }) {
  const seg = quality === 'low' ? 60 : 140;
  const geo = new THREE.PlaneGeometry(WORLD * 2, WORLD * 2, seg, seg).rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uMap: { value: null }, uWorld: { value: WORLD }, uLevel: { value: WATER },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 0.9, 0.7) },
      uSky: { value: new THREE.Color(0.6, 0.75, 0.95) }, uNight: { value: 0 },
      uDeep: { value: new THREE.Color(0x0e4a63) }, uShallow: { value: new THREE.Color(0x3fb8b0) },
    }]),
    vertexShader: `uniform float uTime; varying vec3 vW; varying float vWave;
      #include <fog_pars_vertex>
      void main(){
        vec3 p = position;
        float w = sin(p.x * 0.18 + uTime * 1.3) * 0.12 + sin(p.z * 0.23 - uTime * 1.1) * 0.1 + sin((p.x + p.z) * 0.41 + uTime * 2.1) * 0.05;
        p.y += w; vWave = w;
        vec4 wp = modelMatrix * vec4(p, 1.0); vW = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime, uWorld, uLevel, uNight; uniform sampler2D uMap; uniform vec3 uSunDir, uSunCol, uSky, uDeep, uShallow;
      varying vec3 vW; varying float vWave;
      #include <fog_pars_fragment>
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      float ripples(vec2 p){ return n2(p * 0.35 + uTime * vec2(0.12, 0.05)) * 0.6 + n2(p * 0.9 - uTime * vec2(0.08, 0.15)) * 0.4; }
      void main(){
        vec2 tuv = (vW.xz + uWorld) / (2.0 * uWorld);
        float ground = texture2D(uMap, tuv).r;
        float depth = uLevel - ground;
        if (depth < -0.4) discard;
        // Normale perturbée par des rides animées
        float e = 0.25, r0 = ripples(vW.xz);
        vec3 n = normalize(vec3(r0 - ripples(vW.xz + vec2(e, 0.0)), e * 1.6, r0 - ripples(vW.xz + vec2(0.0, e))));
        vec3 v = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 4.5, depth));
        col = mix(col, uSky, 0.15 + fres * 0.55);
        // Reflet du soleil (ou de la lune)
        vec3 hv = normalize(uSunDir + v);
        float spec = pow(max(dot(n, hv), 0.0), 180.0) * 3.0 + pow(max(dot(n, hv), 0.0), 18.0) * 0.12;
        col += uSunCol * spec * mix(1.0, 0.35, uNight);
        // Écume : le long des berges et sur les crêtes
        float fn = n2(vW.xz * 1.6 + uTime * 0.6) * 0.5 + n2(vW.xz * 3.1 - uTime * 0.4) * 0.5;
        float shore = 1.0 - smoothstep(0.0, 0.9, depth + sin(uTime * 1.5 + vW.x * 0.3) * 0.1);
        float foam = smoothstep(0.45, 0.6, fn * shore + shore * 0.35) + smoothstep(0.17, 0.25, vWave) * fn * 0.5;
        col = mix(col, vec3(0.95, 0.98, 1.0) * mix(1.0, 0.35, uNight), clamp(foam, 0.0, 1.0) * 0.85);
        float alpha = clamp(0.55 + depth * 0.18 + fres * 0.3 + foam, 0.0, 0.96) * smoothstep(-0.4, 0.05, depth);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  mat.uniforms.uMap.value = terrainMap.tex;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WATER;
  mesh.renderOrder = 2;
  mesh.update = (t, env) => {
    const u = mat.uniforms;
    u.uTime.value = t;
    u.uSunDir.value.copy(env.night > 0.5 ? env.sunDir.clone().negate().setY(Math.abs(env.sunDir.y) + 0.25).normalize() : env.sunDir);
    u.uSunCol.value.copy(env.sunColor);
    u.uSky.value.copy(env.hemi.color).multiplyScalar(0.9);
    u.uNight.value = env.night;
    u.uDeep.value.setHex(0x0e4a63).multiplyScalar(1 - env.night * 0.75);
    u.uShallow.value.setHex(0x3fb8b0).multiplyScalar(1 - env.night * 0.75);
  };
  return mesh;
}
