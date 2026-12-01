// Herbe dense calculée sur la carte graphique : des dizaines de milliers de brins dessinés en un seul appel.
// Le champ suit le joueur (les brins « s'enroulent » autour de lui), ondule au vent
// et s'écarte sur son passage. Densité et teinte viennent de la carte du terrain.
import * as THREE from '../lib/three.module.min.js';

export function createGrass({ terrainMap, quality }) {
  const cfg = { low: [16000, 22], medium: [42000, 32], high: [80000, 42] }[quality] || [42000, 32];
  const [N, R] = cfg;

  // Un brin : 3 segments qui s'affinent vers la pointe
  const blade = new THREE.BufferGeometry();
  const pos = [], idx = [];
  const segs = 3;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, w = 0.04 * (1 - t * 0.8);
    if (i < segs) pos.push(-w, t, 0, w, t, 0); else pos.push(0, 1, 0);
  }
  for (let i = 0; i < segs - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const a = (segs - 1) * 2; idx.push(a, a + 1, a + 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const off = new Float32Array(N * 2), rnd = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    off[i * 2] = (Math.random() * 2 - 1) * R; off[i * 2 + 1] = (Math.random() * 2 - 1) * R;
    rnd[i * 4] = Math.random(); rnd[i * 4 + 1] = Math.random(); rnd[i * 4 + 2] = Math.random(); rnd[i * 4 + 3] = Math.random();
  }
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2));
  geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rnd, 4));
  geo.instanceCount = N;

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uPlayer: { value: new THREE.Vector3() }, uR: { value: R },
      uMap: { value: terrainMap.tex }, uWorld: { value: terrainMap.world },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.5, 0.5, 0.6) },
    }]),
    vertexShader: `uniform float uTime, uR, uWorld; uniform vec3 uCenter, uPlayer; uniform sampler2D uMap;
      attribute vec2 aOff; attribute vec4 aRnd;
      varying float vT; varying vec3 vCol; varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){
        vec2 rel = mod(aOff - uCenter.xz + uR, 2.0 * uR) - uR;
        vec2 wp = uCenter.xz + rel;
        vec4 m = texture2D(uMap, (wp + uWorld) / (2.0 * uWorld));
        float keep = step(aRnd.x, m.g * 1.15);
        float edge = 1.0 - smoothstep(uR * 0.65, uR, length(rel));
        float h = (0.28 + aRnd.y * 0.5) * (0.55 + 0.65 * m.g) * (1.0 + (1.0 - m.b) * 0.3) * keep * edge;
        float t = position.y; vT = t;
        float ang = aRnd.z * 6.2832; float c = cos(ang), s = sin(ang);
        vec3 p = vec3(position.x * c, t * h, position.x * s);
        // Vent : grandes rafales + frémissement
        float gust = sin(uTime * 0.9 + wp.x * 0.05 + wp.y * 0.03) * 0.5 + 0.5;
        float wv = sin(uTime * 2.2 + wp.x * 0.35 + wp.y * 0.2 + aRnd.w * 3.0) * (0.25 + gust * 0.45);
        vec2 bend = vec2(wv, wv * 0.4) + vec2(gust * 0.35, 0.1);
        // Le joueur couche l'herbe autour de lui
        vec2 dp = wp - uPlayer.xz; float pd = length(dp);
        bend += normalize(dp + 0.0001) * (1.0 - smoothstep(0.3, 2.2, pd)) * 1.6;
        p.xz += bend * t * t * h * 0.55;
        p.y -= dot(bend, bend) * t * t * h * 0.12;
        vec3 world = vec3(wp.x, m.r - 0.05, wp.y) + p;
        vW = world;
        // Couleurs : prés dorés → marais vert sombre, pointes enneigées en forêt, quelques fleurs
        vec3 baseC = mix(vec3(0.16, 0.30, 0.07), vec3(0.08, 0.19, 0.10), m.b);
        vec3 tipC = mix(vec3(0.78, 0.80, 0.34), vec3(0.36, 0.56, 0.30), m.b);
        tipC = mix(tipC, vec3(0.55, 0.72, 0.25), aRnd.y * 0.5);
        tipC = mix(tipC, vec3(0.92, 0.95, 1.0), m.a * 0.8);
        if (aRnd.w > 0.985 && m.b < 0.5) tipC = aRnd.z > 0.5 ? vec3(1.0, 0.45, 0.65) : (aRnd.z > 0.25 ? vec3(1.0, 0.9, 0.35) : vec3(0.95, 0.95, 1.0));
        vCol = mix(baseC, tipC, t);
        vec4 mvPosition = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uSunDir, uSun, uAmb; varying float vT; varying vec3 vCol; varying vec3 vW;
      #include <fog_pars_fragment>
      void main(){
        vec3 v = normalize(cameraPosition - vW);
        float diff = 0.55 + 0.45 * max(uSunDir.y, 0.0);
        float back = pow(max(dot(-v, uSunDir), 0.0), 4.0) * vT * 0.9; // lumière qui traverse les brins
        vec3 c = vCol * (uAmb * 0.9 + uSun * (diff * 0.55 + back));
        c *= 0.55 + 0.45 * vT; // pied des touffes dans l'ombre
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.update = (t, focus, env) => {
    const u = mat.uniforms;
    u.uTime.value = t;
    u.uCenter.value.copy(focus);
    u.uPlayer.value.copy(focus);
    u.uSunDir.value.copy(env.sunDir);
    u.uSun.value.copy(env.light.color).multiplyScalar(env.light.intensity * 0.42);
    u.uAmb.value.copy(env.hemi.color).multiplyScalar(env.hemi.intensity * 0.55);
  };
  return mesh;
}
