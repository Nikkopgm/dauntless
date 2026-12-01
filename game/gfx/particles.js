// Particules d'ambiance autour du joueur, animées sur la carte graphique :
// lucioles (nuit, prés et marais), braises (Crêtes de Braise), neige (Sylve Givrée),
// pollen doré (prés, le jour), spores (marais).
import * as THREE from '../lib/three.module.min.js';

const KINDS = {
  firefly: { n: 260, r: 34, h: 6, size: 0.55, color: 0xc8ff6a, add: true, motion: 0 },
  ember: { n: 420, r: 34, h: 22, size: 0.42, color: 0xff7a2a, add: true, motion: 1 },
  snow: { n: 1400, r: 30, h: 24, size: 0.22, color: 0xffffff, add: false, motion: 2 },
  pollen: { n: 260, r: 30, h: 7, size: 0.18, color: 0xfff2b0, add: true, motion: 3 },
  spore: { n: 320, r: 30, h: 8, size: 0.3, color: 0x7affd0, add: true, motion: 3 },
};

function makeSystem(kind, terrainMap, scale) {
  const k = KINDS[kind], N = Math.round(k.n * scale);
  const pos = new Float32Array(N * 3), rnd = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() * 2 - 1) * k.r; pos[i * 3 + 1] = Math.random() * k.h; pos[i * 3 + 2] = (Math.random() * 2 - 1) * k.r;
    rnd[i * 2] = Math.random(); rnd[i * 2 + 1] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 2));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: k.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uR: { value: k.r }, uH: { value: k.h }, uSize: { value: k.size },
      uColor: { value: new THREE.Color(k.color) }, uAlpha: { value: 0 }, uMap: { value: terrainMap.tex }, uWorld: { value: terrainMap.world },
      uScale: { value: 600 },
    },
    vertexShader: `uniform float uTime, uR, uH, uSize, uWorld, uScale; uniform vec3 uCenter; uniform sampler2D uMap;
      attribute vec2 aRnd; varying float vA;
      void main(){
        vec3 p = position; float t = uTime;
        #if MOTION == 0
          p += vec3(sin(t * 0.7 + aRnd.x * 40.0) * 2.0, sin(t * 1.3 + aRnd.y * 30.0) * 0.8, cos(t * 0.6 + aRnd.y * 50.0) * 2.0);
          vA = pow(max(sin(t * (1.5 + aRnd.x * 2.0) + aRnd.y * 20.0), 0.0), 3.0);
        #elif MOTION == 1
          p.y = mod(p.y + t * (1.2 + aRnd.x * 2.0), uH);
          p.x += sin(t * 1.7 + aRnd.y * 20.0) * 0.8;
          vA = (1.0 - p.y / uH) * (0.6 + 0.4 * sin(t * 8.0 + aRnd.x * 30.0));
        #elif MOTION == 2
          p.y = mod(p.y - t * (1.6 + aRnd.x), uH);
          p.x += sin(t * 0.8 + aRnd.y * 20.0) * 1.2; p.z += cos(t * 0.6 + aRnd.x * 20.0) * 0.8;
          vA = 0.9;
        #else
          p += vec3(t * 0.6 + sin(t * 0.5 + aRnd.x * 30.0) * 1.5, sin(t * 0.9 + aRnd.y * 25.0) * 0.6, sin(t * 0.4 + aRnd.y * 40.0) * 1.5);
          vA = 0.5 + 0.5 * sin(t * 2.0 + aRnd.x * 30.0);
        #endif
        vec2 rel = mod(p.xz - uCenter.xz + uR, 2.0 * uR) - uR;
        vec2 wp = uCenter.xz + rel;
        float g = texture2D(uMap, (wp + uWorld) / (2.0 * uWorld)).r;
        #if MOTION == 2
          float base = uCenter.y - 4.0;
        #else
          float base = max(g, -3.0);
        #endif
        vec3 world = vec3(wp.x, base + p.y, wp.y);
        vA *= 1.0 - smoothstep(uR * 0.6, uR, length(rel));
        vec4 mv = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uScale / -mv.z;
      }`,
    fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying float vA;
      void main(){
        vec2 d = gl_PointCoord - 0.5; float r = length(d);
        float a = smoothstep(0.5, 0.0, r);
        #if MOTION != 2
          a = a * a * 1.6;
        #endif
        gl_FragColor = vec4(uColor * (1.0 + (1.0 - r * 2.0)), a * vA * uAlpha);
      }`,
    defines: { MOTION: k.motion },
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 3;
  return pts;
}

export function createParticles({ scene, terrainMap, quality }) {
  const scale = quality === 'low' ? 0.45 : quality === 'medium' ? 0.75 : 1;
  const sys = {};
  for (const k in KINDS) { sys[k] = makeSystem(k, terrainMap, scale); scene.add(sys[k]); }
  const target = {};
  return {
    systems: sys,
    update(dt, t, focus, zoneW, env, height) {
      const night = env.night, day = 1 - night, dusk = Math.max(0, 1 - Math.abs(env.elev) / 14);
      target.firefly = Math.min(1, (zoneW.plains + zoneW.marsh * 1.2 + zoneW.village * 0.6) * Math.max(night, dusk * 0.7));
      target.ember = Math.min(1, zoneW.volcanic * 1.4);
      target.snow = zoneW.forest > 0.3 ? Math.min(1, (zoneW.forest - 0.3) * 2.5) : 0;
      target.pollen = Math.min(1, (zoneW.plains + zoneW.village) * day * 0.9);
      target.spore = Math.min(1, zoneW.marsh * 1.3);
      for (const k in sys) {
        const u = sys[k].material.uniforms;
        u.uTime.value = t; u.uCenter.value.set(focus.x, height, focus.z);
        u.uAlpha.value += (target[k] - u.uAlpha.value) * Math.min(1, dt * 1.5);
        u.uScale.value = window.innerHeight * 0.9;
        sys[k].visible = u.uAlpha.value > 0.01;
      }
    },
  };
}
