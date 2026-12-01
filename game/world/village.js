// Village de Brumeval, avant-poste nord et camp du marais (Medieval Village Pack de Quaternius, CC0).
// Toutes les pièces placées sont fusionnées par matériau : une quinzaine d'appels de dessin pour tout le village.
// La nuit, les fenêtres s'allument et les feux de camp éclairent les alentours.
import * as THREE from '../lib/three.module.min.js';
import { loadGLB, bakeStatic, sceneByName, glowTexture } from '../assets.js';
import { mergeGeometries } from '../lib/utils/BufferGeometryUtils.js';

// [modèle, x, z, orientation (rad, null = face au centre), hauteur (m), rayon de collision (0 = aucun)]
export const LAYOUT = [
  ['Inn', 0, 29, null, 11, 6.5],
  ['Blacksmith', 21, -16, null, 8.5, 5.2],
  ['House_1', -20, -16, null, 9, 4.6],
  ['House_2', -24, 12, null, 9.5, 4.8],
  ['House_3', 22, 15, null, 8, 4.3],
  ['House_4', -31, -2, null, 7.5, 4],
  ['Stable', 31, 1, null, 6.5, 5.5],
  ['Bell_Tower', -11, -30, null, 17, 3.8],
  ['Mill', 30, -30, null, 15, 5],
  ['Well', 0, 0, 0, 3.6, 1.7],
  ['MarketStand_1', 11, -5, null, 3.6, 1.6],
  ['MarketStand_2', -10, -7, null, 3.4, 1.5],
  ['Cart', 11, 13, 2.2, 2.4, 1.4],
  ['Hay', 27, 7, 0.3, 1.4, 1], ['Hay', 29, 9, 1.2, 1.4, 1],
  ['Barrel', 15, -12, 0, 1.2, 0.6], ['Barrel', 16.3, -11, 0, 1.2, 0.6], ['Crate', 17, -13.2, 0.4, 1, 0.6],
  ['Cauldron', -17, 8, 0, 1.3, 0.8], ['Bags', 12.5, -2.5, 0.7, 0.9, 0], ['Crate', 9, -8, 0.2, 0.9, 0.5],
  ['Bench_1', -3, 4, 0.2, 0.9, 0], ['Bench_1', 4, -3.5, 2.9, 0.9, 0],
  ['Barrel', 4, 24, 0, 1.2, 0.6], ['Barrel', -4.5, 24.5, 0, 1.2, 0.6],
  ['Gazebo', -26, 26, 0.5, 4.5, 2],
  ['Bonfire_Lit', 6, 6, 0, 1.4, 0.9],
  // Avant-poste nord
  ['WatchTowerWRoof', 7, -112, 0, 13, 2.6], ['Bonfire_Lit', -4, -108, 0, 1.4, 0.9], ['Crate', 10, -108, 0.5, 1, 0.6], ['Barrel', 9.5, -116, 0, 1.2, 0.6],
  ['Banner', -6, -114, 0.6, 3, 0],
  // Camp de la pisteuse au bord du marais
  ['Bonfire_Lit', 59, 9, 0, 1.4, 0.9], ['Cart', 66, 3, 1.4, 2.4, 1.4], ['Crate', 64, 10, 0.3, 1, 0.6], ['Bags', 60.5, 4, 1.1, 0.9, 0],
];
// Clôtures autour des champs du village
for (let a = 0.35; a < 1.25; a += 0.13) LAYOUT.push(['Fence', Math.cos(a) * 38, Math.sin(a) * 38, -a, 1.3, 0]);
for (let a = 3.5; a < 4.4; a += 0.13) LAYOUT.push(['Fence', Math.cos(a) * 38, Math.sin(a) * 38, -a, 1.3, 0]);

export async function createVillage({ scene, heightAt, addCollider }) {
  const gltf = await loadGLB('models/village.glb');
  const baked = {};
  const byMat = new Map();
  const fires = [];
  for (const [name, x, z, rot, h, coll] of LAYOUT) {
    baked[name] ||= bakeStatic(sceneByName(gltf, name).clone());
    const b = baked[name], s = h / b.height;
    // Pose sur le point le plus bas du terrain sous le bâtiment (les fondations s'enfoncent dans les pentes)
    let y = Infinity;
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) y = Math.min(y, heightAt(x + dx * b.radius * s * 0.7, z + dz * b.radius * s * 0.7));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.05, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot ?? Math.atan2(-x, -z)), new THREE.Vector3(s, s, s));
    for (const p of b.parts) {
      const key = p.material.uuid;
      if (!byMat.has(key)) byMat.set(key, { material: p.material, geos: [] });
      byMat.get(key).geos.push(p.geometry.clone().applyMatrix4(m));
    }
    if (coll) addCollider(x, z, coll);
    if (name === 'Bonfire_Lit') fires.push(new THREE.Vector3(x, y, z));
  }

  const windows = [], flames = [];
  for (const { material, geos } of byMat.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), material);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    const n = material.name || '';
    if (/Window/.test(n)) { material.emissive = new THREE.Color(0xffa24a); windows.push(material); }
    if (/Fire/.test(n)) { material.emissive = new THREE.Color(0xff6a1a); material.emissiveIntensity = 2.5; flames.push(material); mesh.castShadow = false; }
    if (material.roughness !== undefined) material.roughness = Math.max(material.roughness, 0.7);
  }

  // Lumière des feux : seulement les deux plus proches du joueur (économie sur mobile)
  const lights = [0, 1].map(() => { const l = new THREE.PointLight(0xff8a3a, 0, 22, 1.4); scene.add(l); return l; });
  const embers = fires.map((p) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff8a3a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.copy(p).setY(p.y + 1.1); s.scale.setScalar(4.5); scene.add(s);
    return s;
  });

  return {
    update(t, env, focus) {
      const night = env.night, dusk = Math.max(0, 1 - Math.abs(env.elev) / 12);
      const glow = Math.max(night, dusk * 0.6);
      for (const w of windows) w.emissiveIntensity = 0.15 + glow * 2.2;
      const fl = 2.2 + Math.sin(t * 13) * 0.3 + Math.sin(t * 7.3) * 0.25;
      for (const f of flames) f.emissiveIntensity = fl;
      embers.forEach((s, i) => { s.material.opacity = 0.35 + glow * 0.35 + Math.sin(t * 11 + i) * 0.08; });
      const near = fires.map((p) => [p, p.distanceToSquared(focus)]).sort((a, b) => a[1] - b[1]);
      lights.forEach((l, i) => {
        const p = near[i]?.[0];
        if (!p) { l.intensity = 0; return; }
        l.position.set(p.x, p.y + 1.8, p.z);
        l.intensity = (18 + glow * 45) * (fl / 2.2);
      });
    },
  };
}
