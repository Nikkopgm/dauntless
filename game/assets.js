// Chargement des modèles 3D (glTF compressés avec meshopt, voir tools/build-assets.mjs)
import * as THREE from './lib/three.module.min.js';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from './lib/utils/SkeletonUtils.js';
import { mergeGeometries } from './lib/utils/BufferGeometryUtils.js';

export const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

// Chemins relatifs au dossier du jeu (et non à la page), pour que dev/gallery.html fonctionne aussi
const BASE = new URL('./', import.meta.url);
const cache = new Map();
export function loadGLB(path) {
  const url = new URL(path, BASE).href;
  if (!cache.has(url)) cache.set(url, loader.loadAsync(url));
  return cache.get(url);
}

// Copie indépendante d'un personnage animé (squelette compris)
export function cloneSkinned(root) {
  return SkeletonUtils.clone(root);
}

// Mise à l'échelle : la plus grande dimension horizontale (ou la hauteur) vaut `size`
export function fitSize(obj, size, axis = 'height') {
  obj.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj, true), s = new THREE.Vector3();
  b.getSize(s);
  const ref = axis === 'height' ? s.y : axis === 'length' ? Math.max(s.x, s.z) : Math.max(s.x, s.y, s.z);
  obj.scale.multiplyScalar(size / (ref || 1));
  return obj;
}

// Attributs compressés (entiers normalisés) → flottants, pour pouvoir les transformer
function toFloat(geo) {
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv', 'color']) {
    const a = geo.attributes[k];
    if (!a) continue;
    const n = a.count, size = a.itemSize, arr = new Float32Array(n * size);
    const get = [a.getX, a.getY, a.getZ, a.getW].map((f) => f.bind(a));
    for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) arr[i * size + c] = get[c](i);
    g.setAttribute(k, new THREE.BufferAttribute(arr, size));
  }
  if (geo.index) g.setIndex(Array.from(geo.index.array));
  return g;
}

// Aplati un modèle statique en une géométrie fusionnée par matériau (prêt pour InstancedMesh).
// Le modèle est recentré au sol (y = 0) et mis à l'échelle via `scale`.
export function bakeStatic(root, scale = 1) {
  root.updateMatrixWorld(true);
  const byMat = new Map();
  const box = new THREE.Box3().setFromObject(root, true);
  const center = box.getCenter(new THREE.Vector3());
  const fix = new THREE.Matrix4().makeScale(scale, scale, scale).multiply(new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z));
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = toFloat(o.geometry);
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(fix, o.matrixWorld));
    if (!g.attributes.normal) g.computeVertexNormals();
    const key = o.material.uuid;
    if (!byMat.has(key)) byMat.set(key, { material: o.material, geos: [] });
    byMat.get(key).geos.push(g);
  });
  const parts = [];
  for (const { material, geos } of byMat.values()) {
    const keys = Object.keys(geos[0].attributes);
    for (const g of geos) for (const k of Object.keys(g.attributes)) if (!keys.includes(k)) g.deleteAttribute(k);
    const geo = geos.length > 1 ? mergeGeometries(geos.map((g) => { for (const k of keys) if (!g.attributes[k]) return null; return g; }).filter(Boolean)) : geos[0];
    geo.computeBoundingSphere();
    parts.push({ geometry: geo, material });
  }
  const size = box.getSize(new THREE.Vector3()).multiplyScalar(scale);
  return { parts, size, height: size.y, radius: Math.max(size.x, size.z) / 2 };
}

// Retrouve une scène d'un fichier multi-scènes (village.glb, nature.glb) par son nom
export function sceneByName(gltf, name) {
  const s = gltf.scenes.find((x) => x.name === name);
  if (!s) throw new Error(`Modèle introuvable : ${name}`);
  return s;
}

// Halo rond et doux (feux, objets lumineux)
let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const ctx = cv.getContext('2d'), g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(cv);
  return glowTex;
}
