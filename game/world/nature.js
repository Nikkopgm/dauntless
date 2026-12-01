// Végétation et rochers (Stylized Nature MegaKit de Quaternius, CC0).
// Chaque modèle est instancié : un appel de dessin par matériau et par niveau de détail.
// Toutes les 0,2 s on trie les instances : hors champ de vision → ignorées,
// proches → modèle complet, lointaines → version simplifiée (« _lod »).
import * as THREE from '../lib/three.module.min.js';
import { loadGLB, bakeStatic, sceneByName } from '../assets.js';
import { addWind } from '../gfx/materials.js';

// Hauteurs cibles (m) et réglages par modèle
const KINDS = {
  CommonTree: { n: 5, h: [8, 12], lod: true, shadow: true, coll: 0.7 },
  Pine: { n: 5, h: [9, 15], lod: true, shadow: true, coll: 0.6 },
  TwistedTree: { list: ['TwistedTree_1', 'TwistedTree_3'], h: [17, 26], lod: true, shadow: true, coll: 1.6 },
  DeadTree: { n: 3, h: [7, 12], lod: true, shadow: true, coll: 0.5 },
  Bush: { list: ['Bush_Common_Flowers'], h: [1.3, 2.4], far: 120 },
  Fern: { list: ['Fern_1'], h: [0.9, 1.5], far: 90 },
  Flowers: { list: ['Flower_3_Group', 'Flower_4_Group'], h: [0.6, 1.0], far: 80 },
  Mushroom: { list: ['Mushroom_Common', 'Mushroom_Laetiporus'], h: [0.35, 0.9], far: 60 },
  Plant: { list: ['Plant_1_Big'], h: [1.2, 2.2], far: 90 },
  Lily: { list: ['Plant_7_Big'], h: [0.15, 0.2], far: 80 },
  Clover: { list: ['Clover_1'], h: [0.4, 0.6], far: 50 },
  Rock: { list: ['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'], h: [0.8, 2.6], far: 200, shadow: true, coll: 0.9 },
  Cliff: { list: ['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'], h: [7, 15], far: 400, shadow: true, coll: 2.2, big: true },
  Pebble: { list: ['Pebble_Round_1', 'Pebble_Round_3'], h: [0.12, 0.2], far: 45 },
  Path: { list: ['RockPath_Round_Wide', 'RockPath_Round_Thin'], h: [0.1, 0.12], far: 90 },
};
const names = (k) => KINDS[k].list || Array.from({ length: KINDS[k].n }, (_, i) => `${k}_${i + 1}`);

export async function createNature(ctx) {
  const { scene, heightAt, zoneAt, zoneWeights, fbm, WORLD, WATER, SPAWNS, addCollider, quality } = ctx;
  const gltf = await loadGLB('models/nature.glb');
  const rand = (a, b) => a + Math.random() * (b - a);
  const density = quality === 'low' ? 0.55 : quality === 'medium' ? 0.8 : 1;

  // --- Matériaux : vent, neige, double face pour les feuilles
  const tuned = new Set();
  function tune(mat, key) {
    if (tuned.has(mat)) return;
    tuned.add(mat);
    const n = mat.name || '';
    if (/Leaves|Leaf/.test(n)) {
      mat.side = THREE.DoubleSide;
      mat.alphaTest = Math.max(mat.alphaTest, 0.45); mat.transparent = false;
      addWind(mat, { amp: /Twisted/.test(n) ? 0.025 : 0.045, start: 2.5, snow: /Pine/.test(n) ? 0.45 : 0 });
    } else if (/Flowers|Grass/.test(n) || /Bush|Fern|Flower|Plant|Clover/.test(key)) {
      mat.side = THREE.DoubleSide; mat.alphaTest = Math.max(mat.alphaTest, 0.4); mat.transparent = false;
      addWind(mat, { amp: 0.1, start: 0.15 });
    }
    if (mat.roughness !== undefined) mat.roughness = Math.max(mat.roughness, 0.85);
    if (mat.metalness !== undefined) mat.metalness = 0;
  }

  // --- Préparation des modèles
  const models = {};
  for (const k in KINDS) for (const name of names(k)) {
    if (models[name]) continue;
    const base = bakeStatic(sceneByName(gltf, name).clone());
    const lod = KINDS[k].lod ? bakeStatic(sceneByName(gltf, `${name}_lod`).clone()) : null;
    for (const p of base.parts) tune(p.material, name);
    if (lod) for (const p of lod.parts) tune(p.material, name);
    models[name] = { base, lod };
  }

  // --- Placement
  const inst = {}; // nom du modèle → liste d'instances
  const dummy = new THREE.Object3D();
  function place(kind, x, z, opts = {}) {
    const K = KINDS[kind], list = names(kind), name = opts.name || list[Math.floor(Math.random() * list.length)];
    const M = models[name];
    const h = opts.h ?? rand(K.h[0], K.h[1]);
    const s = h / M.base.height;
    const y = opts.y ?? heightAt(x, z);
    dummy.position.set(x, y - (K.big ? h * 0.18 : 0.05), z);
    dummy.rotation.set(opts.tilt ? rand(-0.12, 0.12) : 0, rand(0, Math.PI * 2), opts.tilt ? rand(-0.12, 0.12) : 0);
    dummy.scale.set(s * (opts.sx || 1), s, s * (opts.sx || 1));
    dummy.updateMatrix();
    (inst[`${kind}:${name}`] ||= []).push({ m: dummy.matrix.clone(), p: new THREE.Vector3(x, y + h / 2, z), r: Math.max(h / 2, M.base.radius * s), c: opts.color || null, kind });
    if (K.coll) addCollider(x, z, K.lod ? K.coll * Math.min(1.6, Math.max(0.6, h / 10)) : K.big ? M.base.radius * s * 0.75 * (opts.sx || 1) : K.coll * Math.min(1.6, Math.max(0.6, h / 10)), K.lod ? h : 0);
  }
  const inArena = (x, z, r) => SPAWNS.some((sp) => sp.at && Math.hypot(x - sp.at[0], z - sp.at[1]) < r);
  const onPath = (x, z) => Math.abs(x) < 6 && z < -38 && z > -118;
  const col = new THREE.Color();

  // Arbres
  const treeTarget = Math.round(2300 * density);
  let trees = 0;
  for (let i = 0; i < 16000 && trees < treeTarget; i++) {
    const x = rand(-WORLD + 12, WORLD - 12), z = rand(-WORLD + 12, WORLD - 12), d = Math.hypot(x, z);
    if (d < 50 || onPath(x, z) || inArena(x, z, 34)) continue;
    const h = heightAt(x, z);
    if (h < WATER + 0.4) continue;
    const zn = zoneAt(x, z), grove = fbm(x * 0.018 + 7, z * 0.018 - 3), r = Math.random();
    if (zn === 'forest' && r < 0.6 * (0.5 + grove)) { place('Pine', x, z, { color: col.setHSL(0.35, 0.15, rand(0.75, 1.0)).clone() }); trees++; }
    else if (zn === 'plains' && grove > 0.55 && r < 0.4) { place('CommonTree', x, z, { color: col.setHSL(rand(0.15, 0.3), 0.4, rand(0.8, 1)).clone() }); trees++; }
    else if (zn === 'marsh' && r < 0.18) {
      if (Math.random() < 0.35) place('TwistedTree', x, z, { h: rand(12, 20), color: col.setRGB(0.62, 0.78, 0.6).clone() });
      else place('DeadTree', x, z, { color: col.setRGB(0.55, 0.6, 0.5).clone() });
      trees++;
    } else if (zn === 'volcanic' && r < 0.06) { place('DeadTree', x, z, { color: col.setRGB(0.35, 0.28, 0.26).clone() }); trees++; }
    else if (zn === 'forest' && r > 0.97) { place('DeadTree', x, z, { color: col.setRGB(0.8, 0.85, 0.95).clone() }); trees++; }
  }
  // Arbres géants qui servent de repères dans les prés
  for (let i = 0, n = 0; i < 400 && n < 9; i++) {
    const x = rand(-WORLD + 40, WORLD - 40), z = rand(-WORLD + 40, WORLD - 40);
    if (Math.hypot(x, z) < 70 || onPath(x, z) || inArena(x, z, 45) || zoneAt(x, z) !== 'plains' || heightAt(x, z) < WATER + 1) continue;
    place('TwistedTree', x, z, { color: col.setRGB(1, 0.92, 0.8).clone() }); n++;
  }
  // Petite végétation
  const small = Math.round(5200 * density);
  for (let i = 0, n = 0; i < 26000 && n < small; i++) {
    const x = rand(-WORLD + 10, WORLD - 10), z = rand(-WORLD + 10, WORLD - 10), d = Math.hypot(x, z);
    if (d < 22 || onPath(x, z)) continue;
    const h = heightAt(x, z), zn = zoneAt(x, z), r = Math.random();
    if (zn === 'marsh' && h < WATER && h > WATER - 1.6 && r < 0.35) { place('Lily', x, z, { y: WATER + 0.02 }); n++; continue; }
    if (h < WATER + 0.3) continue;
    if (zn === 'plains' || zn === 'village') {
      if (r < 0.10) place('Bush', x, z); else if (r < 0.32) place('Flowers', x, z); else if (r < 0.38) place('Clover', x, z); else if (r < 0.42) place('Rock', x, z); else continue;
    } else if (zn === 'forest') {
      if (r < 0.12) place('Rock', x, z, { color: col.setRGB(0.85, 0.9, 1).clone() }); else if (r < 0.22) place('Mushroom', x, z); else if (r < 0.3) place('Bush', x, z, { color: col.setRGB(0.7, 0.85, 0.8).clone() }); else continue;
    } else if (zn === 'marsh') {
      if (r < 0.3) place('Fern', x, z); else if (r < 0.45) place('Plant', x, z); else if (r < 0.55) place('Mushroom', x, z, { h: rand(0.6, 1.2) }); else continue;
    } else if (zn === 'volcanic') {
      if (r < 0.35) place('Rock', x, z, { color: col.setRGB(0.3, 0.16, 0.13).clone(), tilt: true }); else continue;
    }
    n++;
  }
  // Grandes formations rocheuses
  for (let i = 0, n = 0; i < 900 && n < 60; i++) {
    const x = rand(-WORLD + 25, WORLD - 25), z = rand(-WORLD + 25, WORLD - 25);
    if (Math.hypot(x, z) < 72 || onPath(x, z) || inArena(x, z, 42)) continue;
    const h = heightAt(x, z), zn = zoneAt(x, z);
    if (h < WATER + 0.5) continue;
    const c = zn === 'volcanic' ? col.setRGB(0.3, 0.15, 0.12) : zn === 'forest' ? col.setRGB(0.85, 0.9, 1.05) : zn === 'marsh' ? col.setRGB(0.62, 0.72, 0.6) : col.setRGB(1, 0.95, 0.88);
    place('Cliff', x, z, { color: c.clone(), tilt: true, sx: rand(0.8, 1.4) });
    n++;
  }
  // Chemin de pierres vers l'avant-poste nord, galets
  for (let z = -40; z > -112; z -= 1.8) place('Path', rand(-0.8, 0.8), z, { h: 0.11 });
  for (let i = 0; i < 160; i++) { const a = rand(0, 6.28), r = rand(8, 40); place('Pebble', Math.cos(a) * r, Math.sin(a) * r); }

  // --- Maillages instanciés
  const groups = [];
  for (const key in inst) {
    const list = inst[key], M = models[key.split(':')[1]], K = KINDS[list[0].kind];
    const mk = (model, shadow) => model.parts.map((p) => {
      const im = new THREE.InstancedMesh(p.geometry, p.material, list.length);
      im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; im.count = 0;
      if (list.some((x) => x.c)) { for (let i = 0; i < list.length; i++) im.setColorAt(i, list[i].c || new THREE.Color(1, 1, 1)); }
      scene.add(im);
      return im;
    });
    groups.push({ list, near: mk(M.base, !!K.shadow), far: M.lod ? mk(M.lod, false) : null, nearDist: K.lod ? (quality === 'low' ? 32 : quality === 'medium' ? 42 : 55) : (K.far || 120), farDist: K.far || 330 });
  }

  // --- Tri des instances selon la caméra
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere();
  let timer = 0;
  const lastPos = new THREE.Vector3(1e9, 0, 0), lastDir = new THREE.Vector3();
  const dir = new THREE.Vector3(), white = new THREE.Color(1, 1, 1);
  function update(dt, camera) {
    timer -= dt;
    camera.getWorldDirection(dir);
    if (timer > 0 && lastPos.distanceToSquared(camera.position) < 4 && lastDir.dot(dir) > 0.985) return;
    timer = 0.2; lastPos.copy(camera.position); lastDir.copy(dir);
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pm);
    const fogFar = scene.fog ? scene.fog.far + 20 : 400;
    for (const g of groups) {
      let nN = 0, nF = 0;
      const far = Math.min(g.farDist, fogFar);
      for (let i = 0; i < g.list.length; i++) {
        const it = g.list[i];
        const d = it.p.distanceTo(camera.position);
        if (d - it.r > far) continue;
        sph.center.copy(it.p); sph.radius = it.r * 1.3;
        if (!frustum.intersectsSphere(sph)) continue;
        if (d < g.nearDist || !g.far) {
          for (const im of g.near) { im.setMatrixAt(nN, it.m); if (im.instanceColor) im.setColorAt(nN, it.c || white); }
          nN++;
        } else {
          for (const im of g.far) { im.setMatrixAt(nF, it.m); if (im.instanceColor) im.setColorAt(nF, it.c || white); }
          nF++;
        }
      }
      for (const im of g.near) { im.count = nN; im.visible = nN > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
      if (g.far) for (const im of g.far) { im.count = nF; im.visible = nF > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    }
  }
  return { update, stats: () => Object.fromEntries(Object.entries(inst).map(([k, v]) => [k, v.length])) };
}
