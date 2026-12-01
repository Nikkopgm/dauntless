// Prépare les modèles 3D du jeu à partir des packs CC0 de Quaternius.
//
// Sources (clonées sans historique, voir game/models/CREDITS.md) :
//   SHOWCASE=…/trebeljahr/quaternius-showcase/public/glb
//   FREEMODELS=…/agentkaerf/FreeModels
// Usage : npm install && SHOWCASE=… FREEMODELS=… npm run assets
//
// Ce que fait le script :
//  - créatures, villageois, bâtiments : nettoyage, fusion des doublons, rééchantillonnage des animations
//  - géométrie compressée avec meshopt (décodée par MeshoptDecoder dans le navigateur)
//  - nature : tous les modèles retenus fusionnés dans un seul fichier (textures partagées),
//    une version simplifiée (« _lod ») pour chaque arbre, textures réduites et converties en WebP.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, weld, simplify, textureCompress, mergeDocuments, unpartition, meshopt } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const SHOWCASE = process.env.SHOWCASE, FREE = process.env.FREEMODELS;
if (!SHOWCASE || !FREE) { console.error('Définir SHOWCASE et FREEMODELS'); process.exit(1); }
const OUT = path.resolve(import.meta.dirname, '../game/models');
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

const kb = (f) => `${Math.round(fs.statSync(f).size / 1024)} Ko`;
async function clean(doc, tex = 512) {
  // Les couleurs de sommets et tangentes inutilisées alourdissent les fichiers
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    for (const k of ['_TANGENT', 'TANGENT']) if (p.getAttribute(k)) p.setAttribute(k, null);
  }
  await doc.transform(dedup(), weld(), prune(), resample(), unpartition(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 82 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  return doc;
}
async function copyModel(src, dst, tex) {
  const doc = await clean(await io.read(src), tex);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  await io.write(dst, doc);
  console.log('  ', path.relative(OUT, dst), kb(dst));
}

// --- Créatures (Ultimate Animated Animals, Easy Enemy, Animated Dinosaurs)
console.log('Créatures');
for (const [pack, name] of [['animals_pack', 'Bull'], ['animals_pack', 'Wolf'], ['animals_pack', 'Stag'], ['easy_enemies_pack', 'Frog'],
  ['dinosaurs_pack', 'Velociraptor'], ['dinosaurs_pack', 'Stegosaurus'], ['dinosaurs_pack', 'Triceratops'], ['dinosaurs_pack', 'Trex']]) {
  await copyModel(`${SHOWCASE}/${pack}/${name}.glb`, `${OUT}/creatures/${name}.glb`);
}

// --- Villageois animés (Ultimate Modular Men / Women)
console.log('Villageois');
for (const [pack, name, out] of [['Ultimate Modular Men- Feb 2022', 'Farmer', 'Farmer'], ['Ultimate Modular Men- Feb 2022', 'Adventurer', 'Adventurer_M'],
  ['Ultimate Modular Men- Feb 2022', 'King', 'King'], ['Ultimate Modular Women - April 2022', 'Witch', 'Witch'],
  ['Ultimate Modular Women - April 2022', 'Medieval', 'Medieval_F'], ['Ultimate Modular Women - April 2022', 'Adventurer', 'Adventurer_F']]) {
  await copyModel(`${FREE}/${pack}/Individual Characters/glTF/${name}.gltf`, `${OUT}/npc/${out}.glb`);
}

// --- Héros (KayKit Adventurers, CC0) : recompressés sur place (meshopt + WebP), noms des armes conservés
console.log('Héros');
for (const name of ['Barbarian', 'Knight', 'Mage', 'Rogue', 'Rogue_Hooded']) {
  const f = `${OUT}/${name}.glb`;
  const doc = await io.read(f);
  if (doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === 'EXT_meshopt_compression')) { console.log('   déjà compressé :', name); continue; }
  await copyModel(f, f, 1024);
}

// --- Village (Medieval Village Pack) : un seul fichier, une scène par bâtiment
console.log('Village');
{
  const names = ['House_1', 'House_2', 'House_3', 'House_4', 'Inn', 'Blacksmith', 'Mill', 'Bell_Tower', 'Stable', 'Sawmill', 'Well', 'Bonfire_Lit',
    'MarketStand_1', 'MarketStand_2', 'Cart', 'Barrel', 'Hay', 'Fence', 'Gazebo', 'Bench_1', 'Crate', 'Bags', 'Cauldron'];
  const main = await io.read(`${SHOWCASE}/medieval_village_pack/${names[0]}.glb`);
  main.getRoot().listScenes()[0].setName(names[0]);
  for (const n of names.slice(1)) {
    const d = await io.read(`${SHOWCASE}/medieval_village_pack/${n}.glb`);
    d.getRoot().listScenes()[0].setName(n);
    mergeDocuments(main, d);
  }
  for (const n of ['Watchtower', 'WatchTowerWRoof', 'Banner']) {
    const d = await io.read(`${SHOWCASE}/modular_medieval_buildings_pack/${n}.glb`);
    d.getRoot().listScenes()[0].setName(n);
    mergeDocuments(main, d);
  }
  await clean(main);
  await io.write(`${OUT}/village.glb`, main);
  console.log('   village.glb', kb(`${OUT}/village.glb`));
}

// --- Nature (Stylized Nature MegaKit) : un seul fichier + niveaux de détail
console.log('Nature');
{
  const dir = `${FREE}/Stylized Nature MegaKit[Standard]/glTF`;
  const trees = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5', 'Pine_1', 'Pine_2', 'Pine_3', 'Pine_4', 'Pine_5',
    'TwistedTree_1', 'TwistedTree_3', 'DeadTree_1', 'DeadTree_2', 'DeadTree_3'];
  const small = ['Bush_Common', 'Bush_Common_Flowers', 'Fern_1', 'Flower_3_Group', 'Flower_4_Group', 'Mushroom_Common', 'Mushroom_Laetiporus',
    'Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3', 'Plant_1_Big', 'Plant_7_Big', 'Clover_1', 'Grass_Wispy_Short', 'Pebble_Round_1', 'Pebble_Round_3',
    'RockPath_Round_Wide', 'RockPath_Round_Thin'];
  let main = null;
  const add = (d) => { if (main) mergeDocuments(main, d); else main = d; };
  for (const n of [...trees, ...small]) {
    const d = await io.read(`${dir}/${n}.gltf`);
    d.getRoot().listScenes()[0].setName(n);
    add(d);
    if (trees.includes(n)) {
      const l = await io.read(`${dir}/${n}.gltf`);
      l.getRoot().listScenes()[0].setName(`${n}_lod`);
      await l.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.2, error: 0.03, lockBorder: false }));
      add(l);
    }
  }
  // Les cartes de normales d'écorce coûtent cher sur mobile pour un gain faible : on les retire
  for (const m of main.getRoot().listMaterials()) if (/Bark/.test(m.getName())) m.setNormalTexture(null);
  await clean(main, 1024);
  await io.write(`${OUT}/nature.glb`, main);
  console.log('   nature.glb', kb(`${OUT}/nature.glb`));
}
