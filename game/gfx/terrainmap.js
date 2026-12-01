// Texture qui résume le terrain pour les shaders (eau, herbe) :
// R = altitude, G = densité d'herbe, B = teinte de l'herbe (0 prés dorés → 1 marais), A = neige
import * as THREE from '../lib/three.module.min.js';

export function createTerrainMap({ heightAt, zoneWeights, WORLD, WATER, size = 256, clearings = [] }) {
  const data = new Uint16Array(size * size * 4);
  const H = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 * WORLD - WORLD, z = (j / (size - 1)) * 2 * WORLD - WORLD;
    const h = heightAt(x, z), w = zoneWeights(x, z), d = Math.hypot(x, z);
    let grass = w.plains * 1.0 + w.marsh * 0.75 + w.forest * 0.12;
    grass *= THREE.MathUtils.smoothstep(h, WATER + 0.2, WATER + 1.0);
    grass *= 1 - THREE.MathUtils.smoothstep(h, 20, 30);
    grass *= 0.15 + 0.85 * THREE.MathUtils.smoothstep(d, 26, 44); // le village est tondu : herbe rase et clairsemée
    for (const c of clearings) grass *= THREE.MathUtils.smoothstep(Math.hypot(x - c[0], z - c[1]), c[2] * 0.6, c[2]);
    const hue = Math.min(1, w.marsh * 1.6 + w.forest * 0.6);
    const k = (j * size + i) * 4;
    data[k] = H(h); data[k + 1] = H(Math.max(0, Math.min(1, grass))); data[k + 2] = H(hue); data[k + 3] = H(w.forest);
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return { tex, world: WORLD };
}
