import * as THREE from './lib/three.module.min.js';
import { MONSTERS, SPAWNS, NPCS, QUESTS, ITEMS, ZONES, CLASSES } from './data.js';
import { TEX, rep } from './textures.js';
import { mergeGeometries } from './lib/utils/BufferGeometryUtils.js';
import { makeHero } from './heroes.js';
import { loadHero, MODEL_CFG } from './models.js';
import { createEnvironment } from './gfx/env.js';
import { createPost, detectQuality } from './gfx/post.js';
import { createTerrainMap } from './gfx/terrainmap.js';
import { createWater } from './gfx/water.js';
import { createGrass } from './gfx/grass.js';
import { createParticles } from './gfx/particles.js';
import { shared as matShared, rimModel } from './gfx/materials.js';
import { createNature } from './world/nature.js';
import { createVillage } from './world/village.js';
import { glowTexture, loadGLB } from './assets.js';
import { LAYOUT as VILLAGE_LAYOUT } from './world/village.js';
import { SPELLS, RARITY, MATERIALS, NODES } from './rpg/data.js';
import { initRpg, computeStats, rollLoot, addItem, addMats, starterLegendary, talentPointsFree } from './rpg/systems.js';
import { createRpgUI } from './rpg/ui.js';
import { attachCreature, animateCreature, preloadCreatures, makeVillager, VILLAGERS, WANDERERS } from './creatures.js';

// ====================================================================
// Utilitaires
// ====================================================================
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const $ = (id) => document.getElementById(id);
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

function hash(x, z) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}
function fbm(x, z) {
  let s = 0, a = 1, f = 1, n = 0;
  for (let i = 0; i < 4; i++) { s += vnoise(x * f, z * f) * a; n += a; a *= 0.5; f *= 2; }
  return s / n;
}

// ====================================================================
// Monde : zones & relief
// ====================================================================
const WORLD = 300, WATER = -3;
const ZDIR = { forest: [0, -1], marsh: [1, 0], volcanic: [0, 1], plains: [-1, 0] };

function zoneWeights(x, z) {
  const d = Math.hypot(x, z) || 1;
  const wob = (fbm(x * 0.02 + 9, z * 0.02 + 9) - 0.5) * 0.8;
  const a = Math.atan2(z, x) + wob;
  const nx = Math.cos(a), nz = Math.sin(a);
  const ring = smooth(70, 120, d);
  const w = {};
  for (const k in ZDIR) w[k] = Math.pow(Math.max(0, nx * ZDIR[k][0] + nz * ZDIR[k][1]), 2) * ring;
  w.plains += 1 - ring;
  return w;
}
function zoneAt(x, z) {
  if (Math.hypot(x, z) < 42) return 'village';
  const w = zoneWeights(x, z);
  let best = 'plains', bv = -1;
  for (const k in w) if (w[k] > bv) { bv = w[k]; best = k; }
  return best;
}
function heightAt(x, z) {
  const d = Math.hypot(x, z);
  const w = zoneWeights(x, z);
  let h = (fbm(x * 0.012 + 50, z * 0.012 + 50) - 0.5) * 20 + (fbm(x * 0.06, z * 0.06) - 0.5) * 3;
  h += w.marsh * -7;
  h += w.volcanic * (fbm(x * 0.03 + 3, z * 0.03) * 30 - 4);
  h += w.forest * 3;
  h *= smooth(28, 70, d);
  const edge = Math.max(Math.abs(x), Math.abs(z));
  h += smooth(250, 300, edge) * 45;
  return h;
}

// ====================================================================
// Rendu
// ====================================================================
const params = new URLSearchParams(location.search);
const QUALITY = detectQuality();
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: QUALITY === 'low', powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = QUALITY === 'low' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.info.autoReset = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 1400);
// Ciel, soleil/lune, brouillard, cycle jour/nuit (?t=0.3 pour fixer l'heure dans les tests)
const env = createEnvironment({ renderer, scene, quality: QUALITY, startTime: params.has('t') ? +params.get('t') : 0.29 });
if (params.has('t')) env.paused = true;
const sun = env.light;
const post = createPost(renderer, scene, camera, QUALITY);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  post.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = w < h ? 75 : 60;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// --- Terrain
const ZCOL = {
  village: new THREE.Color(0.58, 0.5, 0.34), plains: new THREE.Color(0.42, 0.64, 0.28),
  forest: new THREE.Color(0.86, 0.9, 0.98), marsh: new THREE.Color(0.3, 0.42, 0.3),
  volcanic: new THREE.Color(0.32, 0.22, 0.19),
};
{
  const SEG = QUALITY === 'low' ? 160 : 240;
  const geo = new THREE.PlaneGeometry(WORLD * 2, WORLD * 2, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = [], lava = [];
  const c = new THREE.Color(), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = heightAt(x, z);
    pos.setY(i, h);
    const w = zoneWeights(x, z);
    c.setRGB(0, 0, 0);
    let tot = 0;
    for (const k in w) { tmp.copy(ZCOL[k]).multiplyScalar(w[k]); c.add(tmp); tot += w[k]; }
    c.multiplyScalar(1 / tot);
    const d = Math.hypot(x, z);
    c.lerp(ZCOL.village, 1 - smooth(20, 45, d));
    const n = fbm(x * 0.15, z * 0.15) * 0.25 + 0.85;
    c.multiplyScalar(n * 1.15);
    if (h < WATER + 0.6) c.lerp(new THREE.Color(0.55, 0.5, 0.36), 0.6);
    if (h > 18) c.lerp(new THREE.Color(0.45, 0.42, 0.48), smooth(18, 30, h));
    if (h > 30) c.lerp(new THREE.Color(0.92, 0.94, 1.0), smooth(30, 42, h)); // neige des sommets
    if (w.forest > 0.4) c.lerp(new THREE.Color(0.62, 0.7, 0.9), (fbm(x * 0.05, z * 0.05) - 0.4) * 0.8 * w.forest); // ombres bleutées
    // Coulées de lave qui rougeoient dans les Crêtes de Braise
    const lv = w.volcanic > 0.5 ? smooth(0.64, 0.72, fbm(x * 0.08, z * 0.08)) * smooth(0.5, 0.8, w.volcanic) : 0;
    if (lv > 0) c.lerp(new THREE.Color(0.25, 0.08, 0.03), lv);
    lava.push(lv);
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setAttribute('lava', new THREE.Float32BufferAttribute(lava, 1));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: TEX.ground });
  mat.customProgramCacheKey = () => 'terrain-peint';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = matShared.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float lava; varying float vLava; varying vec3 vWp; varying vec3 vNw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLava = lava; vWp = position; vNw = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uTime; varying float vLava; varying vec3 vWp; varying vec3 vNw;
      float th(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float tn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(th(i), th(i + vec2(1, 0)), f.x), mix(th(i + vec2(0, 1)), th(i + vec2(1, 1)), f.x), f.y); }
      // Bruit « coup de pinceau » : légèrement posterisé pour un rendu peint à la main
      float brush(vec2 p){ float n = tn(p) * 0.6 + tn(p * 2.3 + 7.0) * 0.3 + tn(p * 5.1) * 0.1; return mix(n, floor(n * 5.0 + 0.5) / 5.0, 0.55); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          // Grandes taches de couleur peintes : zones plus chaudes et plus froides
          float b1 = brush(vWp.xz * 0.045), b2 = brush(vWp.xz * 0.16 + 31.0);
          vec3 base = diffuseColor.rgb;
          base *= 0.86 + b1 * 0.26;
          base = mix(base, base * vec3(1.12, 1.06, 0.82), smoothstep(0.55, 0.8, b2) * 0.5);
          base = mix(base, base * vec3(0.85, 0.95, 1.08), smoothstep(0.45, 0.2, b2) * 0.4);
          // Falaises : strates de roche peintes sur les pentes raides
          float slope = 1.0 - normalize(vNw).y;
          float cliff = smoothstep(0.28, 0.5, slope + (b2 - 0.5) * 0.15);
          float strata = floor(vWp.y * 0.55 + tn(vWp.xz * 0.08) * 1.6);
          float band = fract(strata * 0.37);
          vec3 rock = mix(vec3(0.46, 0.39, 0.34), vec3(0.66, 0.58, 0.5), band);
          rock = mix(rock, rock * vec3(0.55, 0.42, 0.4), smoothstep(0.6, 0.1, dot(base, vec3(0.33))) * 0.6); // roches sombres en zone volcanique
          rock *= 0.82 + 0.3 * brush(vec2(vWp.x + vWp.z, vWp.y * 3.0) * 0.35);
          rock = mix(rock, vec3(0.92, 0.95, 1.0), smoothstep(30.0, 40.0, vWp.y) * 0.8); // neige des sommets
          diffuseColor.rgb = mix(base, rock, cliff);
          // Herbe plus claire sur le haut des bosses (lumière peinte)
          diffuseColor.rgb *= 1.0 + (normalize(vNw).y - 0.85) * 0.6 * (1.0 - cliff);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // Croûte sombre traversée de veines incandescentes qui s'écoulent lentement
        float flow = sin(vWp.x * 0.55 + sin(vWp.z * 0.35) * 2.0 - uTime * 0.6) * sin(vWp.z * 0.6 + sin(vWp.x * 0.3) * 2.0 + uTime * 0.4);
        float veins = smoothstep(0.1, 0.75, abs(flow)) * 0.85 + 0.15;
        float pulse = 0.8 + 0.2 * sin(uTime * 1.7 + vWp.x * 0.15 + vWp.z * 0.1);
        totalEmissiveRadiance += vec3(1.0, 0.3, 0.04) * smoothstep(0.35, 1.0, vLava) * veins * pulse * 2.2;`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);

}

// --- Végétation & rochers (instanciés) + grille de collision
const colGrid = new Map();
const CELL = 8;
// tree : hauteur de l'arbre (0 sinon) — sa cime bloque la caméra
function addCollider(x, z, r, tree = 0) {
  const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  if (!colGrid.has(k)) colGrid.set(k, []);
  colGrid.get(k).push({ x, z, r, tree });
}
// Obstacle assez gros pour cacher le joueur (bâtiments, rochers, grands arbres)
function blockedAt(x, z) {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const list = colGrid.get(`${cx + i},${cz + j}`);
    if (list) for (const o of list) {
      const d = Math.hypot(x - o.x, z - o.z);
      if (o.tree ? d < Math.max(2, o.tree * 0.28) : (o.r > 1.1 && d < o.r + 0.4)) return true;
    }
  }
  return false;
}
function pushOut(p, radius) {
  const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const list = colGrid.get(`${cx + i},${cz + j}`);
    if (!list) continue;
    for (const o of list) {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + radius;
      if (d < m && d > 0.0001) { p.x = o.x + dx / d * m; p.z = o.z + dz / d * m; }
    }
  }
}

// --- Îles flottantes à l'horizon (non affectées par le brouillard)
{
  const tint = new THREE.Color(0xb8a0d0);
  const rockM = new THREE.MeshLambertMaterial({ color: new THREE.Color(0x8a7a90).lerp(tint, 0.35), map: rep(TEX.stone, 2), fog: false });
  const grassM = new THREE.MeshLambertMaterial({ color: new THREE.Color(0x6aa070).lerp(tint, 0.35), fog: false });
  const pineM = new THREE.MeshLambertMaterial({ color: new THREE.Color(0x2a5a5a).lerp(tint, 0.3), fog: false });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + rand(-0.2, 0.2), r = rand(430, 560), s = rand(14, 34);
    const g = new THREE.Group();
    const under = new THREE.Mesh(new THREE.ConeGeometry(1, 2.4, 7, 2), rockM); under.rotation.x = Math.PI; under.position.y = -1.2;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1, 0.25, 7), grassM);
    g.add(under, top);
    for (let k = 0; k < 4; k++) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.35, 6), pineM);
      t.position.set(rand(-0.6, 0.6), 0.3, rand(-0.6, 0.6)); g.add(t);
    }
    g.scale.setScalar(s);
    g.position.set(Math.cos(a) * r, rand(60, 150), Math.sin(a) * r);
    g.rotation.y = rand(0, 6);
    scene.add(g);
  }
}

// --- Carte du terrain (eau, herbe, particules), eau, herbe, particules, nature, village
const terrainMap = createTerrainMap({ heightAt, zoneWeights, WORLD, WATER, clearings: [...SPAWNS.filter((sp) => sp.at).map((sp) => [...sp.at, 14]), ...VILLAGE_LAYOUT.filter((b) => b[5] > 1).map((b) => [b[1], b[2], b[5] + 1.5])] });
const water = createWater({ terrainMap, WATER, WORLD, quality: QUALITY });
scene.add(water);
const grass = createGrass({ terrainMap, quality: QUALITY });
scene.add(grass);
const particles = createParticles({ scene, terrainMap, quality: QUALITY });
let nature = null, village = null;
const worldReady = Promise.all([
  createNature({ scene, heightAt, zoneAt, zoneWeights, fbm, WORLD, WATER, SPAWNS, addCollider, quality: QUALITY }).then((n) => { nature = n; }),
  createVillage({ scene, heightAt, addCollider }).then((v) => { village = v; }),
]).catch((e) => console.error('Décor indisponible', e));
// Précharge les héros et les créatures : changement de classe instantané, pas de monstre invisible
worldReady.then(() => { for (const c of Object.values(MODEL_CFG)) loadGLB(`models/${c.file}.glb`).catch(() => {}); preloadCreatures().catch(() => {}); });

// ====================================================================
// Joueur
// ====================================================================
let hunter = makeHero('guerrier');
scene.add(hunter.g);
// Le modèle simple s'affiche tout de suite, puis il est remplacé par le personnage animé dès qu'il est chargé
let heroToken = 0;
function swapHero(h) {
  scene.remove(hunter.g);
  hunter = h;
  hunter.g.position.copy(player.pos);
  hunter.g.rotation.y = player.rot;
  scene.add(hunter.g);
}
function setHeroModel(id) {
  const token = ++heroToken;
  swapHero(makeHero(id));
  loadHero(id).then((h) => { rimModel(h.g, 0.9); if (token === heroToken) swapHero(h); }).catch((e) => console.warn('Modèle 3D indisponible', e));
}

const player = {
  pos: new THREE.Vector3(0, 0, 8), rot: Math.PI, hp: 100, maxHp: 100, st: 100,
  level: 1, xp: 0, gold: 0, weapon: 0, potions: 3, cls: null,
  atk: 0, atkT: 0, combo: 0, queued: false, hitDone: false, comboTimer: 0,
  dodgeT: 0, dodgeDir: new THREE.Vector3(), skillCd: 0, skillT: 0, potionCd: 0,
  lastHurt: -99, dead: false, inv: {},
};
const xpNext = (l) => Math.round(100 * Math.pow(l, 1.5));
const CLS = () => CLASSES[player.cls || 'guerrier'];
// Statistiques calculées (équipement + talents + effets temporaires), recalculées à chaque changement
let STATS = null;
const stats = () => STATS || recalc();
function recalc() {
  STATS = computeStats(player, CLS());
  player.maxHp = STATS.hp;
  player.hp = Math.min(player.hp, player.maxHp);
  return STATS;
}
const maxHpFor = () => recalc().hp;
const attackValue = () => (10 + 3 * player.level + stats().atk) * (1 + 0.3 * player.weapon) * CLS().dmg * (1 + stats().dmgPct);
const playerDmg = () => attackValue();
const spellDmg = (mult) => attackValue() * mult * (1 + stats().spell);
const rollCrit = () => Math.random() < stats().crit;
const SPELL_LIST = () => SPELLS[player.cls || 'guerrier'];

// ====================================================================
// Monstres
// ====================================================================
const monsters = [];
const ringGeo = new THREE.RingGeometry(0.85, 1, 40); ringGeo.rotateX(-Math.PI / 2);
const discGeo = new THREE.CircleGeometry(1, 40); discGeo.rotateX(-Math.PI / 2);
const rectGeo = new THREE.PlaneGeometry(1, 1); rectGeo.rotateX(-Math.PI / 2); rectGeo.translate(0, 0, 0.5);
const teleMat = () => new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.3, depthWrite: false, depthTest: false });

function makeMonsterMesh(def) {
  // Le modèle animé est ajouté dès qu'il est chargé (voir attachCreature)
  const g = new THREE.Group();
  const s = def.size;
  // Barre de vie flottante
  const hb = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.18), new THREE.MeshBasicMaterial({ color: 0x000000, depthTest: false, transparent: true, opacity: 0.6 }));
  const fgG = new THREE.PlaneGeometry(1.56, 0.13); fgG.translate(0.78, 0, 0);
  const fg = new THREE.Mesh(fgG, new THREE.MeshBasicMaterial({ color: 0xe2473b, depthTest: false }));
  fg.position.x = -0.78; fg.position.z = 0.01;
  bg.renderOrder = fg.renderOrder = 10;
  hb.add(bg, fg);
  hb.position.y = s * 2.1 + 0.6;
  hb.visible = false;
  g.add(hb);
  return { g, hb, fg };
}

function spawnMonster(type, x, z, home) {
  const def = MONSTERS[type];
  const m = makeMonsterMesh(def);
  const mon = {
    type, def, mesh: m, pos: new THREE.Vector3(x, heightAt(x, z), z), home: home || new THREE.Vector3(x, 0, z),
    rot: rand(0, 6.28), hp: def.hp, maxHp: def.hp, state: 'idle', t: rand(0, 3), wanderTo: null,
    atk: null, tele: null, cd: rand(0.5, 1.5), dead: false, respawnT: 0, flash: 0, enraged: false, walk: 0, slowT: 0,
  };
  m.g.position.copy(mon.pos);
  scene.add(m.g);
  monsters.push(mon);
  attachCreature(type, def, m.g).then((rig) => { mon.rig = rig; }).catch((e) => console.warn('Créature indisponible', type, e));
  return mon;
}

function randomPointInZone(zone, cx = 0, cz = 0, r = WORLD - 25) {
  for (let i = 0; i < 400; i++) {
    const x = cx + rand(-r, r), z = cz + rand(-r, r);
    if (Math.abs(x) > WORLD - 25 || Math.abs(z) > WORLD - 25) continue;
    if (zoneAt(x, z) === zone && heightAt(x, z) > WATER + 0.3 && Math.hypot(x, z) > 60) return [x, z];
  }
  return [cx, cz];
}

for (const sp of SPAWNS) {
  if (sp.at) { spawnMonster(sp.type, sp.at[0], sp.at[1]); continue; }
  for (let i = 0; i < sp.count; i++) {
    const [x, z] = randomPointInZone(sp.zone);
    spawnMonster(sp.type, x, z);
  }
}

// ====================================================================
// PNJ & objets à ramasser
// ====================================================================
const npcs = {};
function makeMarker() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const tex = new THREE.CanvasTexture(cv);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sp.scale.set(1.6, 1.6, 1); sp.renderOrder = 20;
  sp.userData = { cv, tex, cur: null };
  return sp;
}
function setMarker(sp, ch, color) {
  const key = ch + color;
  if (sp.userData.cur === key) return;
  sp.userData.cur = key;
  const ctx = sp.userData.cv.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  if (ch) {
    ctx.font = 'bold 54px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 6; ctx.strokeStyle = '#000'; ctx.strokeText(ch, 32, 34);
    ctx.fillStyle = color; ctx.fillText(ch, 32, 34);
  }
  sp.userData.tex.needsUpdate = true;
}
for (const id in NPCS) {
  const n = NPCS[id];
  const g = new THREE.Group();
  const marker = makeMarker(); marker.position.y = 3.6; g.add(marker);
  const V = VILLAGERS[id];
  if (V) makeVillager(V.file, V.h).then((v) => { g.add(v.model); npcs[id].v = v; }).catch((e) => console.warn('PNJ indisponible', id, e));
  const [x, z] = n.at;
  g.position.set(x, heightAt(x, z), z);
  g.rotation.y = n.face || 0;
  scene.add(g);
  addCollider(x, z, 0.7);
  npcs[id] = { id, ...n, g, marker, pos: g.position, face0: n.face || 0, greeted: false };
}
// Villageois de passage
const wanderers = [];
for (const w of WANDERERS) {
  makeVillager(w.file, w.h, w.tint).then((v) => {
    const g = new THREE.Group(); g.add(v.model);
    const [x, z] = w.path[0];
    g.position.set(x, heightAt(x, z), z);
    scene.add(g);
    wanderers.push({ ...w, v, g, i: 1, wait: rand(0, 4) });
  }).catch(() => {});
}
function updateVillagers(dt) {
  for (const id in npcs) {
    const n = npcs[id];
    if (!n.v) continue;
    const d = n.pos.distanceTo(player.pos);
    if (d < 40) n.v.mixer.update(dt);
    // Se tourne vers le joueur et le salue quand il approche
    const target = d < 7 ? Math.atan2(player.pos.x - n.pos.x, player.pos.z - n.pos.z) : n.face0;
    n.g.rotation.y += angDiff(n.g.rotation.y, target) * Math.min(1, dt * 4);
    if (d < 6 && !n.greeted) { n.greeted = true; n.v.play('Wave', { once: true, then: 'Idle' }); }
    if (d > 10) n.greeted = false;
  }
  for (const w of wanderers) {
    const d = w.g.position.distanceTo(player.pos);
    if (d < 60) w.v.mixer.update(dt);
    if (w.wait > 0) { w.wait -= dt; w.v.play('Idle'); continue; }
    const [tx, tz] = w.path[w.i];
    const dx = tx - w.g.position.x, dz = tz - w.g.position.z, dist = Math.hypot(dx, dz);
    if (dist < 0.4) { w.i = (w.i + 1) % w.path.length; w.wait = rand(2, 6); continue; }
    w.v.play('Walk');
    w.g.rotation.y += angDiff(w.g.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 5);
    w.g.position.x += dx / dist * 1.4 * dt; w.g.position.z += dz / dist * 1.4 * dt;
    w.g.position.y = heightAt(w.g.position.x, w.g.position.z);
  }
}

const pickups = [];
{
  const geos = { flower: new THREE.OctahedronGeometry(0.4, 0), moss: new THREE.DodecahedronGeometry(0.4, 0), amber: new THREE.OctahedronGeometry(0.5, 0) };
  for (const id in ITEMS) {
    const it = ITEMS[id];
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(it.color).multiplyScalar(2.4) });
    const haloMat = new THREE.SpriteMaterial({ map: glowTexture(), color: it.color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < it.count; i++) {
      const [x, z] = randomPointInZone(it.zone);
      const m = new THREE.Mesh(geos[it.shape], mat);
      const y = heightAt(x, z) + 0.8;
      m.position.set(x, y, z);
      const halo = new THREE.Sprite(haloMat); halo.scale.setScalar(2.2); m.add(halo);
      scene.add(m);
      pickups.push({ id, mesh: m, base: y, active: true, t: 0 });
    }
  }
}

// ====================================================================
// Butin au sol : faisceau lumineux de la couleur de la rareté, ramassé en passant dessus
// ====================================================================
const drops = [];
const beamGeo = new THREE.CylinderGeometry(0.35, 0.35, 1, 10, 1, true).translate(0, 0.5, 0);
const gemGeo = new THREE.OctahedronGeometry(0.4, 0);
function spawnDrop(it, at, i, n) {
  const R = RARITY[it.rarity], a = (i / Math.max(1, n)) * Math.PI * 2 + rand(0, 1), r = n > 1 ? 2.2 : 1.2;
  const x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r, y = Math.max(heightAt(x, z), WATER);
  const g = new THREE.Group(); g.position.set(x, y, z);
  const hBeam = { neutre: 2.5, rare: 5, epique: 8, legendaire: 14 }[it.rarity];
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(R.hex).multiplyScalar(1.6), transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.scale.set(1, hBeam, 1);
  const gem = new THREE.Mesh(gemGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(R.hex).multiplyScalar(2.2) }));
  gem.position.y = 0.9;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: R.hex, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(it.rarity === 'legendaire' ? 4 : 2.4); halo.position.y = 0.9;
  g.add(beam, gem, halo);
  scene.add(g);
  drops.push({ it, g, gem, beam, t: 0, warned: false });
  if (it.rarity === 'epique' || it.rarity === 'legendaire') toast(`${it.rarity === 'legendaire' ? '🌟' : '💜'} Butin ${R.name.toLowerCase()} : <b style="color:${R.color}">${it.name}</b>`);
}
function updateDrops(dt) {
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.t += dt;
    d.gem.rotation.y += dt * 2.5; d.gem.position.y = 0.9 + Math.sin(d.t * 3) * 0.15;
    d.beam.material.opacity = 0.35 + Math.sin(d.t * 4) * 0.1;
    const dist = Math.hypot(d.g.position.x - player.pos.x, d.g.position.z - player.pos.z);
    if (dist < 2.2 && !player.dead) {
      if (addItem(player, d.it)) {
        const R = RARITY[d.it.rarity];
        toast(`🎒 <b style="color:${R.color}">${d.it.name}</b>`);
        scene.remove(d.g); drops.splice(i, 1); save();
        continue;
      } else if (!d.warned) { d.warned = true; toast('🎒 Sac plein ! Recyclez ou vendez des objets.'); }
    } else if (dist > 4) d.warned = false;
    if (d.t > 180) { scene.remove(d.g); drops.splice(i, 1); }
  }
}

// ====================================================================
// Points de récolte : filons, bûches, herbes, cristaux, obsidienne
// ====================================================================
const nodes = [];
{
  const stoneM = new THREE.MeshLambertMaterial({ color: 0x8a8070, map: TEX.stone });
  const barkM = new THREE.MeshLambertMaterial({ color: 0x8a6040, map: rep(TEX.bark, 1, 2) });
  const leafM = new THREE.MeshLambertMaterial({ color: 0x3a7a30 });
  const rockG = new THREE.DodecahedronGeometry(1, 0).scale(1.2, 0.8, 1.1);
  const shardG = new THREE.OctahedronGeometry(0.35, 0).scale(0.6, 1.6, 0.6);
  const logG = mergeLogs();
  function mergeLogs() {
    const gs = [];
    for (const [x, y, z] of [[-0.35, 0.3, 0], [0.35, 0.3, 0], [0, 0.85, 0]]) gs.push(new THREE.CylinderGeometry(0.32, 0.32, 2.2, 8).rotateZ(Math.PI / 2).translate(x * 0.2, y, z + x));
    return mergeGeometries(gs);
  }
  const herbG = mergeGeometries([0, 1, 2, 3, 4].map((i) => new THREE.ConeGeometry(0.12, 0.9, 5).translate(Math.cos(i * 1.3) * 0.3, 0.45, Math.sin(i * 1.3) * 0.3)));
  const bulbG = mergeGeometries([0, 1, 2].map((i) => new THREE.SphereGeometry(0.13, 6, 5).translate(Math.cos(i * 2.1) * 0.25, 0.95, Math.sin(i * 2.1) * 0.25)));
  const shardsG = mergeGeometries([0, 1, 2, 3].map((i) => shardG.clone().rotateZ((i - 1.5) * 0.35).translate(Math.cos(i * 1.7) * 0.5, 0.75, Math.sin(i * 1.7) * 0.5)));
  for (const id in NODES) {
    const N = NODES[id];
    const glowM = new THREE.MeshLambertMaterial({ color: N.color, emissive: N.color, emissiveIntensity: 1.4 });
    for (const zone in N.zones) for (let i = 0; i < N.zones[zone]; i++) {
      const [x, z] = randomPointInZone(zone);
      const g = new THREE.Group();
      if (N.look === 'ore') { const r = new THREE.Mesh(rockG, id === 'obsidienne' ? new THREE.MeshLambertMaterial({ color: 0x1a1414, map: TEX.stone }) : stoneM); r.position.y = 0.4; g.add(r, new THREE.Mesh(shardsG, glowM)); }
      if (N.look === 'wood') { const l = new THREE.Mesh(logG, barkM); g.add(l); const s = new THREE.Mesh(shardsG, glowM); s.scale.setScalar(0.4); s.position.y = 0.9; g.add(s); }
      if (N.look === 'herb') g.add(new THREE.Mesh(herbG, leafM), new THREE.Mesh(bulbG, glowM));
      if (N.look === 'crystal') { const c = new THREE.Mesh(shardsG, glowM); c.scale.setScalar(1.6); g.add(c); }
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: N.color, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.position.y = 1.2; halo.scale.setScalar(2.4); g.add(halo);
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      g.position.set(x, heightAt(x, z), z); g.rotation.y = rand(0, 6.28);
      scene.add(g);
      nodes.push({ id, N, g, halo, active: true, t: 0 });
    }
  }
}
let nodeT = 0;
function updateNodes(dt) {
  nodeT -= dt;
  const vis = nodeT <= 0;
  if (vis) nodeT = 0.5;
  for (const n of nodes) {
    if (!n.active) { n.t -= dt; if (n.t <= 0) { n.active = true; n.g.visible = true; } continue; }
    if (vis) n.g.visible = n.g.position.distanceTo(player.pos) < 110;
    if (n.g.visible) n.halo.material.opacity = 0.45 + Math.sin(clock.elapsedTime * 3 + n.g.position.x) * 0.2;
  }
}
function harvest(n) {
  const got = {};
  for (const k in n.N.give) { const [a, b] = n.N.give[k]; const v = a + Math.floor(Math.random() * (b - a + 1)); if (v > 0) got[k] = v; }
  addMats(player, got);
  n.active = false; n.g.visible = false; n.t = 90;
  dmgNum(n.g.position.clone().setY(n.g.position.y + 2), Object.entries(got).map(([k, v]) => `+${v} ${MATERIALS[k].icon}`).join(' '), 'heal');
  toast(Object.entries(got).map(([k, v]) => `${MATERIALS[k].icon} ${MATERIALS[k].name} ×${v}`).join(' · '));
  if (hunter.anim) hunter.play('Interact', { once: true, dur: 0.6 });
  save();
}

// ====================================================================
// Quêtes & sauvegarde
// ====================================================================
let Q = {}; // id -> { s: 'active'|'done', p: [..] }
let rpgUI = null;
const SAVE_KEY = 'echo-colosses-v1';
function save() {
  const { level, xp, gold, weapon, potions, inv, cls, equip, bag, mats, talents, uid, starter } = player;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ level, xp, gold, weapon, potions, inv, cls, Q, equip, bag, mats, talents, uid, starter })); } catch (e) { /* stockage indisponible */ }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (!d) return;
    Object.assign(player, { level: d.level, xp: d.xp, gold: d.gold, weapon: d.weapon, potions: d.potions, inv: d.inv || {}, cls: CLASSES[d.cls] ? d.cls : null,
      equip: d.equip || {}, bag: d.bag || [], mats: d.mats || {}, talents: d.talents || {}, uid: d.uid || 1, starter: !!d.starter });
    Q = d.Q || {};
  } catch (e) { /* sauvegarde illisible : on repart de zéro */ }
}
load();
initRpg(player);
player.hp = 1e9;
player.maxHp = maxHpFor(player.level);
player.hp = player.maxHp;
if (player.cls) setHeroModel(player.cls);

// Arme légendaire offerte au début de l'aventure (une seule fois par partie)
function giveStarter() {
  if (player.starter || !player.cls) return;
  player.starter = true;
  const it = starterLegendary(player, player.cls);
  if (player.equip.arme) addItem(player, player.equip.arme);
  player.equip.arme = it;
  recalc(); player.hp = player.maxHp;
  save();
  setTimeout(() => {
    toast(`🌟 Arme légendaire obtenue : <b style="color:${RARITY.legendaire.color}">${it.name}</b>`);
    setTimeout(() => toast('Ouvrez le sac 🎒 pour voir ses statistiques'), 1500);
  }, 900);
}

const qById = Object.fromEntries(QUESTS.map((q) => [q.id, q]));
const qAvailable = (q) => !Q[q.id] && (q.req || []).every((r) => Q[r]?.s === 'done') && player.level >= (q.minLvl || 1);
const qReady = (q) => Q[q.id]?.s === 'active' && q.obj.every((o, i) => Q[q.id].p[i] >= o.n);
const activeQuests = () => QUESTS.filter((q) => Q[q.id]?.s === 'active');

function progress(kind, id) {
  let changed = false;
  for (const q of activeQuests()) {
    q.obj.forEach((o, i) => {
      if (o.t === kind && o.id === id && Q[q.id].p[i] < o.n) {
        Q[q.id].p[i]++;
        changed = true;
        if (Q[q.id].p[i] === o.n) toast(`✔ ${objText(o)} (${o.n}/${o.n})`);
        if (qReady(q)) toast(`Quête prête : retournez voir ${NPCS[q.turnin].name}`);
      }
    });
  }
  if (changed) { save(); renderTracker(); }
  return changed;
}
function objText(o) {
  if (o.t === 'kill') return `Vaincre : ${MONSTERS[o.id].name}`;
  if (o.t === 'collect') return `Récolter : ${ITEMS[o.id].name}`;
  return '';
}
function rewardText(r) {
  const parts = [];
  if (r.xp) parts.push(`${r.xp} XP`);
  if (r.gold) parts.push(`${r.gold} 🪙`);
  if (r.weapon) parts.push(`Arme améliorée (+${r.weapon})`);
  if (r.potions) parts.push(`+${r.potions} potions`);
  return 'Récompense : ' + parts.join(' · ');
}

function renderTracker() {
  const el = $('tracker');
  el.innerHTML = activeQuests().map((q) => {
    const lines = q.obj.map((o, i) => {
      const p = Q[q.id].p[i], ok = p >= o.n;
      return `<div class="${ok ? 'ok' : ''}">${objText(o)} ${Math.min(p, o.n)}/${o.n}</div>`;
    });
    if (qReady(q)) lines.push(`<div class="ok">→ Parler à ${NPCS[q.turnin].name}</div>`);
    return `<div class="q"><b>${q.title}</b>${lines.join('')}</div>`;
  }).join('');
}

// ====================================================================
// Interface : dialogues, journal, toasts, dégâts
// ====================================================================
let uiOpen = false;
function toast(msg) {
  const d = document.createElement('div');
  d.className = 'toast'; d.innerHTML = msg;
  const wrap = document.createElement('div'); wrap.appendChild(d);
  $('toasts').appendChild(wrap);
  setTimeout(() => wrap.remove(), 3000);
}
const dmgNums = [];
const _v = new THREE.Vector3();
function dmgNum(pos, text, cls = '') {
  const el = document.createElement('div');
  el.className = 'dn ' + cls; el.textContent = text;
  $('dmg').appendChild(el);
  dmgNums.push({ el, p: pos.clone().add(new THREE.Vector3(rand(-0.6, 0.6), 0, rand(-0.6, 0.6))), t: 0 });
}
function updateDmgNums(dt) {
  for (let i = dmgNums.length - 1; i >= 0; i--) {
    const d = dmgNums[i];
    d.t += dt; d.p.y += dt * 2;
    _v.copy(d.p).project(camera);
    if (d.t > 0.9 || _v.z > 1) { d.el.remove(); dmgNums.splice(i, 1); continue; }
    d.el.style.left = ((_v.x + 1) / 2 * innerWidth) + 'px';
    d.el.style.top = ((1 - _v.y) / 2 * innerHeight) + 'px';
    d.el.style.opacity = 1 - Math.max(0, d.t - 0.5) * 2.5;
  }
}

function openDialog(npc) {
  uiOpen = true;
  if (npc.v) npc.v.play('Interact', { once: true, then: 'Idle' });
  const dlg = $('dialog');
  $('dlgName').textContent = npc.name;
  const btns = $('dlgBtns'); btns.innerHTML = '';
  const addBtn = (label, fn, ghost) => {
    const b = document.createElement('button'); b.textContent = label; if (ghost) b.className = 'ghost';
    b.onclick = fn; btns.appendChild(b);
  };
  const close = () => { dlg.classList.add('hidden'); uiOpen = false; };

  // Priorité : rendre une quête, puis en proposer une, sinon bavarder
  const turnin = QUESTS.find((q) => q.turnin === npc.id && qReady(q));
  const offer = QUESTS.find((q) => q.giver === npc.id && qAvailable(q));
  const locked = QUESTS.find((q) => q.giver === npc.id && !Q[q.id] && (q.req || []).every((r) => Q[r]?.s === 'done') && player.level < (q.minLvl || 1));
  $('dlgRew').textContent = '';
  if (turnin) {
    $('dlgTitle').textContent = turnin.title;
    $('dlgText').textContent = turnin.done;
    $('dlgRew').textContent = rewardText(turnin.rew);
    addBtn('Terminer la quête', () => { completeQuest(turnin); close(); });
  } else if (offer) {
    $('dlgTitle').textContent = offer.title;
    $('dlgText').textContent = offer.text;
    $('dlgRew').textContent = rewardText(offer.rew);
    addBtn('Plus tard', close, true);
    addBtn('Accepter', () => {
      Q[offer.id] = { s: 'active', p: offer.obj.map(() => 0) };
      toast(`Nouvelle quête : ${offer.title}`);
      save(); renderTracker(); close();
    });
  } else {
    $('dlgTitle').textContent = '';
    let line = npc.idle;
    if (locked) line = `Reviens quand tu seras plus aguerri (niveau ${locked.minLvl}).`;
    const pending = QUESTS.find((q) => q.turnin === npc.id && Q[q.id]?.s === 'active');
    if (pending) line = pending.remind || 'Alors, ça avance ?';
    $('dlgText').textContent = line;
    addBtn('Au revoir', close);
  }
  // L'herboriste remplit toujours les potions
  if (npc.id === 'lysa' && player.potions < 3) {
    player.potions = 3; updatePotions(); save();
    $('dlgText').textContent += ' (Lysa remplit vos potions.)';
  }
  dlg.classList.remove('hidden');
}

function completeQuest(q) {
  Q[q.id].s = 'done';
  const r = q.rew;
  toast(`Quête terminée : ${q.title}`);
  if (r.gold) player.gold += r.gold;
  if (r.weapon) { player.weapon += r.weapon; toast('⚒ Votre hache est plus tranchante !'); }
  if (r.potions) { player.potions += r.potions; updatePotions(); }
  for (const o of q.obj) if (o.t === 'collect') player.inv[o.id] = Math.max(0, (player.inv[o.id] || 0) - o.n);
  if (r.xp) gainXp(r.xp);
  if (q.final) setTimeout(() => toast('🏆 Les Terres Sauvages sont sauvées. Vous êtes une légende !'), 1200);
  save(); renderTracker();
}

function gainXp(n) {
  player.xp += n;
  while (player.xp >= xpNext(player.level)) {
    player.xp -= xpNext(player.level);
    player.level++;
    player.maxHp = maxHpFor(player.level); player.hp = player.maxHp;
    toast(`⭐ Niveau ${player.level} ! +1 point de talent 🌟`);
    rpgUI?.updateBadges();
  }
  save();
}

function openLog() {
  uiOpen = true;
  const list = QUESTS.filter((q) => Q[q.id]).map((q) => {
    const st = Q[q.id];
    const objs = q.obj.map((o, i) => `${objText(o)} ${Math.min(st.p[i], o.n)}/${o.n}`).join('<br>');
    return `<div class="q ${st.s === 'done' ? 'done' : ''}"><b>${q.title}</b> ${st.s === 'done' ? '✔' : ''}<br><small>${q.text}</small><br>${objs || `Parler à ${NPCS[q.turnin].name}`}</div>`;
  });
  const avail = QUESTS.filter(qAvailable).map((q) => `<div class="q">❗ <b>${q.title}</b> — voir ${NPCS[q.giver].name}</div>`);
  $('logList').innerHTML = (list.concat(avail).join('') || '<p>Aucune quête pour le moment. Cherchez les ❗ au village.</p>')
    + `<p><small>${CLS().icon} ${CLS().name} · Niveau ${player.level} · Arme +${player.weapon} · ${player.gold} 🪙</small></p>`;
  $('log').classList.remove('hidden');
}
$('bLog').onclick = openLog;
$('bClass').onclick = () => { $('log').classList.add('hidden'); uiOpen = false; showClassSelect(); };
$('bLogClose').onclick = () => { $('log').classList.add('hidden'); uiOpen = false; };
$('bReset').onclick = () => {
  if (!confirm('Effacer la progression et recommencer ?')) return;
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* rien */ }
  location.reload();
};
function updatePotions() { $('potN').textContent = player.potions; }

// ====================================================================
// Entrées : tactile + clavier + souris
// ====================================================================
const input = { mx: 0, mz: 0, keys: {} };
let camYaw = Math.PI, camPitch = 0.45, camDist = 16, camDistCur = 16;
let joyId = null, joyO = { x: 0, y: 0 }, camId = null, camLast = { x: 0, y: 0 };
const joy = $('joy'), knob = $('knob');

const touchLayer = $('touch');
touchLayer.addEventListener('pointerdown', (e) => {
  if (uiOpen) return;
  if (e.clientX < innerWidth * 0.45 && joyId === null) {
    joyId = e.pointerId; joyO = { x: e.clientX, y: e.clientY };
    joy.style.left = (e.clientX - 60) + 'px'; joy.style.top = (e.clientY - 60) + 'px'; joy.style.bottom = 'auto';
    joy.style.opacity = 1;
  } else {
    pinchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinchPts.size === 2) { pinch0 = { span: pinchSpan(), dist: camDist }; camId = null; }
    else if (camId === null) { camId = e.pointerId; camLast = { x: e.clientX, y: e.clientY }; }
  }
  touchLayer.setPointerCapture(e.pointerId);
});
const pinchPts = new Map();
let pinch0 = null;
const pinchSpan = () => { const [a, b] = [...pinchPts.values()]; return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); };
touchLayer.addEventListener('pointermove', (e) => {
  if (pinchPts.has(e.pointerId)) {
    pinchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch0 && pinchPts.size >= 2) { camDist = clamp(pinch0.dist * pinch0.span / pinchSpan(), 6, 32); return; }
  }
  if (e.pointerId === joyId) {
    let dx = e.clientX - joyO.x, dy = e.clientY - joyO.y;
    const d = Math.hypot(dx, dy), max = 50;
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    input.mx = dx / max; input.mz = dy / max;
  } else if (e.pointerId === camId) {
    camYaw -= (e.clientX - camLast.x) * 0.006;
    camPitch = clamp(camPitch + (e.clientY - camLast.y) * 0.004, 0.1, 1.2);
    camLast = { x: e.clientX, y: e.clientY };
  }
});
const endPtr = (e) => {
  if (e.pointerId === joyId) {
    joyId = null; input.mx = input.mz = 0; knob.style.transform = '';
    joy.style.left = '30px'; joy.style.top = ''; joy.style.bottom = '40px'; joy.style.opacity = '';
  }
  if (e.pointerId === camId) camId = null;
  pinchPts.delete(e.pointerId);
  if (pinchPts.size < 2) pinch0 = null;
};
touchLayer.addEventListener('pointerup', endPtr);
touchLayer.addEventListener('pointercancel', endPtr);
window.addEventListener('wheel', (e) => { camDist = clamp(camDist + e.deltaY * 0.01, 6, 32); }, { passive: true });

rpgUI = createRpgUI({
  player, spells: SPELL_LIST, stats, attackValue, cast,
  changed: () => { recalc(); save(); updatePotions(); rpgUI.updateBadges(); },
  toast, setOpen: (v) => { uiOpen = v; }, questItemName: (k) => ITEMS[k]?.name || k,
});
rpgUI.refreshSpells();
const bindBtn = (id, fn) => $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (!uiOpen) fn(); });
bindBtn('bAtk', attack);
bindBtn('bDodge', dodge);
bindBtn('bPotion', potion);
bindBtn('bInteract', interact);
$('bBag').onclick = () => { if (!uiOpen) rpgUI.openBag(); };
$('bTal').onclick = () => { if (!uiOpen) rpgUI.openTalents(); };
// Zoom : boutons, molette, pincement à deux doigts
const zoom = (d) => { camDist = clamp(camDist + d, 6, 32); };
bindBtn('bZin', () => zoom(-3));
bindBtn('bZout', () => zoom(3));

window.addEventListener('keydown', (e) => {
  input.keys[e.code] = true;
  if (uiOpen) { if (e.code === 'Escape') { $('dialog').classList.add('hidden'); $('log').classList.add('hidden'); rpgUI.closeAll(); uiOpen = false; } return; }
  if (e.repeat) return;
  if (e.code === 'KeyJ') attack();
  if (e.code === 'Space') { e.preventDefault(); dodge(); }
  if (e.code === 'KeyK') cast(0);
  if (/^Digit[1-5]$/.test(e.code)) cast(+e.code.slice(5) - 1);
  if (e.code === 'KeyB' || e.code === 'KeyI') rpgUI.openBag();
  if (e.code === 'KeyT') rpgUI.openTalents();
  if (e.code === 'KeyR') potion();
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyL') openLog();
});
window.addEventListener('keyup', (e) => { input.keys[e.code] = false; });

// ====================================================================
// Actions du joueur
// ====================================================================
function nearestMonster(range) {
  let best = null, bd = range;
  for (const m of monsters) {
    if (m.dead) continue;
    const d = m.pos.distanceTo(player.pos) - m.def.size;
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}
function attack() {
  if (player.dead || player.dodgeT > 0 || player.skillT > 0) return;
  if (player.atk > 0) { if (player.atkT > 0.18) player.queued = true; return; }
  startSwing();
}
function startSwing() {
  player.combo = player.comboTimer > 0 ? (player.combo % 3) + 1 : 1;
  player.atk = player.combo; player.atkT = 0; player.hitDone = false; player.queued = false;
  const t = nearestMonster(CLS().kind === 'ranged' ? CLS().range : 7);
  if (t) player.rot = Math.atan2(t.pos.x - player.pos.x, t.pos.z - player.pos.z);
  if (hunter.anim) {
    const list = hunter.cfg.atk;
    hunter.play(list[(player.combo - 1) % list.length], { once: true, dur: CLS().swing * (player.combo === 3 ? 1.4 : 1) * 1.1 });
  }
}
function dodge() {
  const cost = CLS().dodgeCost * (1 - stats().dodgeCost);
  if (player.dead || player.dodgeT > 0 || player.st < cost) return;
  player.st -= cost;
  player.atk = 0; player.queued = false;
  let dx = input.mx, dz = input.mz;
  const kx = (input.keys.KeyD || input.keys.ArrowRight ? 1 : 0) - (input.keys.KeyA || input.keys.KeyQ || input.keys.ArrowLeft ? 1 : 0);
  const kz = (input.keys.KeyS || input.keys.ArrowDown ? 1 : 0) - (input.keys.KeyW || input.keys.KeyZ || input.keys.ArrowUp ? 1 : 0);
  dx += kx; dz += kz;
  if (Math.hypot(dx, dz) < 0.1) player.dodgeDir.set(Math.sin(player.rot), 0, Math.cos(player.rot));
  else player.dodgeDir.copy(moveDir(dx, dz));
  player.rot = Math.atan2(player.dodgeDir.x, player.dodgeDir.z);
  player.dodgeT = 0.35;
  if (hunter.anim) hunter.play('Dodge_Forward', { once: true, dur: 0.45 });
}
// Lance le sort n° i de la roue (0 à 4)
function cast(i) {
  const S = SPELL_LIST()[i], p = player;
  if (!S || p.dead || p.dodgeT > 0 || p.skillT > 0 || uiOpen) return;
  if (p.cds[i] > 0) { if (p.cds[i] > 0.5) dmgNum(p.pos.clone().setY(p.pos.y + 3), `${S.icon} ${p.cds[i].toFixed(1)} s`, ''); return; }
  const st = stats();
  const free = st.freeCast && Math.random() < st.freeCast;
  p.cdMax ||= [1, 1, 1, 1, 1];
  p.cdMax[i] = p.cds[i] = free ? 0.6 : S.cd * (1 - st.cdr);
  if (free) dmgNum(p.pos.clone().setY(p.pos.y + 3.2), '🌟 Sans recharge', 'heal');
  p.curSpell = S; p.atk = 0; p.queued = false; p.hitDone = false;
  p.skillT = S.fx === 'buff' || S.fx === 'blink' ? 0.35 : 0.6;
  if (S.invuln) p.invulnT = S.fx === 'dance' ? 0.2 + (S.count || 1) * 0.18 : 0.7;
  const t = nearestMonster(S.range || 12);
  if (t && S.fx !== 'blink' && S.fx !== 'dash') p.rot = Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z);
  if (hunter.anim) hunter.play(S.fx === 'buff' ? hunter.cfg.skill : (S.fx === 'nova' && S.spin ? hunter.cfg.skill : hunter.cfg.atk[i % hunter.cfg.atk.length] || hunter.cfg.skill), { once: true, dur: 0.7 });
  if (S.fx === 'shadow') shadowStep(S);
  if (S.fx === 'blink') blink(S);
  if (S.fx === 'dash') dash(S);
}
function potion() {
  if (player.dead || player.potions <= 0 || player.potionCd > 0 || player.hp >= player.maxHp) return;
  player.potions--; player.potionCd = 1.5;
  const heal = Math.round(player.maxHp * 0.5 * (1 + stats().healPct));
  player.hp = Math.min(player.maxHp, player.hp + heal);
  dmgNum(player.pos.clone().setY(player.pos.y + 2.5), `+${heal}`, 'heal');
  updatePotions(); save();
}
let interactTarget = null;
function interact() {
  if (!interactTarget || uiOpen) return;
  if (interactTarget.kind === 'npc') openDialog(interactTarget.ref);
  else if (interactTarget.kind === 'node') harvest(interactTarget.ref);
  else {
    const p = interactTarget.ref;
    p.active = false; p.mesh.visible = false; p.t = 45;
    player.inv[p.id] = (player.inv[p.id] || 0) + 1;
    if (!progress('collect', p.id)) { player.gold += 3; dmgNum(p.mesh.position, '+3 🪙'); }
    else dmgNum(p.mesh.position, ITEMS[p.id].name);
    save();
  }
}

const _f = new THREE.Vector3();
function moveDir(ix, iz) {
  // Transforme l'entrée écran en direction monde relative à la caméra
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
  const rx = -fz, rz = fx;
  return _f.set(rx * ix - fx * iz, 0, rz * ix - fz * iz).normalize();
}

function hitMonster(m, dmg, crit) {
  if (m.dead) return 0;
  const S = stats();
  if (S.execute && m.hp < m.maxHp * 0.3) dmg *= 1 + S.execute;
  const d = Math.round(dmg * (crit ? 1 + S.critDmg : 1) * rand(0.9, 1.1));
  if (S.lifesteal) player.hp = Math.min(player.maxHp, player.hp + d * S.lifesteal);
  m.hp -= d; m.flash = 0.12;
  if (m.state === 'idle' || m.state === 'return') m.state = 'chase';
  dmgNum(m.pos.clone().setY(m.pos.y + m.def.size * 2), d, crit ? 'crit' : '');
  if (m.def.boss && !m.enraged && m.hp < m.maxHp * 0.4) { m.enraged = true; toast(`${m.def.name} entre en furie !`); }
  if (m.hp <= 0) killMonster(m);
  return d;
}
function killMonster(m) {
  m.dead = true; m.state = 'dead'; m.respawnT = m.def.boss ? 120 : 30;
  clearTele(m);
  if (m.rig) { m.rig.play('death', { once: true, fade: 0.1 }); m.deathT = 2.2; } else m.mesh.g.visible = false;
  m.mesh.hb.visible = false;
  const lvlDiff = player.level - m.def.lvl;
  const xp = Math.round(m.def.xp * (lvlDiff > 3 ? 0.3 : 1));
  gainXp(xp);
  player.gold += m.def.gold;
  dmgNum(m.pos.clone().setY(m.pos.y + 1.5), `+${xp} XP`, 'heal');
  const loot = rollLoot(player, m.type, m.def, player.cls, stats().mf);
  const mk = Object.keys(loot.mats);
  if (mk.length) {
    addMats(player, loot.mats);
    addFx(0.4, null, () => dmgNum(m.pos.clone().setY(m.pos.y + 2.4), mk.map((k) => `+${loot.mats[k]} ${MATERIALS[k].icon}`).join(' '), ''));
  }
  loot.items.forEach((it, i) => spawnDrop(it, m.pos, i, loot.items.length));
  if (m.def.boss) toast(`🏆 ${m.def.name} est vaincu !`);
  progress('kill', m.type);
  save();
}
function hurtPlayer(dmg, from) {
  if (player.dead || player.dodgeT > 0 || player.invulnT > 0) return;
  dmg = Math.max(1, Math.round(dmg * (1 - stats().reduction)));
  player.hp -= dmg; player.lastHurt = clock.elapsedTime;
  if (player.hp <= 0 && stats().cheatDeath && clock.elapsedTime - player.lastCheat > 60) {
    player.lastCheat = clock.elapsedTime; player.hp = Math.round(player.maxHp * 0.3);
    toast('👼 Seconde vie !'); pillar(player.pos, 0xffffff);
  }
  dmgNum(player.pos.clone().setY(player.pos.y + 2.4), `-${dmg}`, 'hurt');
  if (from) { // petit recul
    const dx = player.pos.x - from.x, dz = player.pos.z - from.z, d = Math.hypot(dx, dz) || 1;
    player.pos.x += dx / d * 1.2; player.pos.z += dz / d * 1.2;
  }
  if (player.hp <= 0) die();
}
function die() {
  player.dead = true; player.hp = 0;
  if (hunter.anim) hunter.play('Death_A', { once: true });
  $('dead').classList.remove('hidden');
  for (const m of monsters) { clearTele(m); if (!m.dead) { m.state = 'return'; m.hp = m.maxHp; m.enraged = false; } }
  setTimeout(() => {
    player.gold = Math.floor(player.gold * 0.9);
    player.pos.set(0, 0, 8); player.hp = player.maxHp; player.st = 100; player.dead = false;
    if (hunter.anim) hunter.play(hunter.cfg.idle, { once: false });
    player.potions = Math.max(player.potions, 1); updatePotions();
    $('dead').classList.add('hidden');
    save();
  }, 2500);
}

// ====================================================================
// IA des monstres
// ====================================================================
function clearTele(m) { if (m.tele) { scene.remove(m.tele); m.tele.geometry !== ringGeo && m.tele.material.dispose(); m.tele = null; } }

function startAttack(m) {
  const atks = m.def.attacks;
  const dist = m.pos.distanceTo(player.pos);
  // Choix pondéré selon la distance
  const usable = atks.filter((a) => dist <= (a.maxRange || a.range + m.def.size + 1.5) && (!a.minRange || dist >= a.minRange));
  if (!usable.length) return false;
  const a = usable[Math.floor(Math.random() * usable.length)];
  const fury = m.enraged ? 0.75 : 1;
  m.rot = Math.atan2(player.pos.x - m.pos.x, player.pos.z - m.pos.z);
  const fwd = new THREE.Vector3(Math.sin(m.rot), 0, Math.cos(m.rot));
  m.atk = { a, t: 0, wind: a.windup * fury, fwd };
  m.state = 'windup';
  let mesh;
  if (a.type === 'charge') {
    mesh = new THREE.Mesh(rectGeo, teleMat());
    mesh.scale.set(a.width, 1, a.length);
    mesh.rotation.y = m.rot;
    mesh.position.set(m.pos.x, 0, m.pos.z);
    m.atk.origin = m.pos.clone();
  } else {
    const r = a.type === 'bite' ? m.def.size * 1.2 + 0.6 : a.radius;
    const c = a.type === 'bite' ? m.pos.clone().addScaledVector(fwd, m.def.size * 1.1 + 0.8) : (a.type === 'leap' ? player.pos.clone() : m.pos.clone());
    mesh = new THREE.Mesh(discGeo, teleMat());
    mesh.scale.set(r, 1, r);
    mesh.position.set(c.x, 0, c.z);
    m.atk.center = c; m.atk.r = r;
  }
  mesh.position.y = heightAt(mesh.position.x, mesh.position.z) + 0.15;
  mesh.renderOrder = 5;
  scene.add(mesh); m.tele = mesh;
  return true;
}

function resolveAttack(m) {
  const { a } = m.atk;
  const dmg = Math.round(a.dmg * (m.enraged ? 1.25 : 1));
  if (a.type === 'charge') {
    // Le joueur est-il dans le rectangle de charge ?
    const o = m.atk.origin, f = m.atk.fwd;
    const rx = player.pos.x - o.x, rz = player.pos.z - o.z;
    const along = rx * f.x + rz * f.z, side = Math.abs(rx * f.z - rz * f.x);
    if (along > 0 && along < a.length && side < a.width / 2 + 0.4) hurtPlayer(dmg, m.pos);
    m.state = 'charging'; m.atk.t = 0;
    m.atk.target = o.clone().addScaledVector(f, a.length - m.def.size);
  } else {
    const c = m.atk.center;
    const d = Math.hypot(player.pos.x - c.x, player.pos.z - c.z);
    if (a.type === 'leap') { m.pos.x = c.x; m.pos.z = c.z; }
    if (d < m.atk.r + 0.4) hurtPlayer(dmg, c);
    m.state = 'recover'; m.t = a.recover || 0.8;
    if (a.type !== 'bite') shake = 0.35;
  }
  clearTele(m);
}

function updateMonster(m, dt) {
  if (m.dead) {
    if (m.deathT > 0) {
      m.deathT -= dt;
      if (m.rig) m.rig.mixer.update(dt);
      if (m.deathT < 0.6) m.mesh.g.position.y -= dt * m.def.size * 1.5; // s'enfonce dans le sol
      if (m.deathT <= 0) m.mesh.g.visible = false;
    }
    m.respawnT -= dt;
    if (m.respawnT <= 0) {
      m.dead = false; m.hp = m.maxHp; m.enraged = false; m.state = 'idle';
      m.pos.set(m.home.x, heightAt(m.home.x, m.home.z), m.home.z); m.mesh.g.visible = true;
      if (m.rig) m.rig.play('idle', { fade: 0 });
    }
    return;
  }
  const def = m.def, toP = player.pos.distanceTo(m.pos), homeD = Math.hypot(m.pos.x - m.home.x, m.pos.z - m.home.z);
  m.slowT = Math.max(0, m.slowT - dt);
  if (m.stunT > 0) {
    m.stunT -= dt;
    if (m.state === 'windup' || m.state === 'charging') { clearTele(m); m.state = 'chase'; }
    if (m.rig && m.mesh.g.visible) { m.rig.play('idle'); m.rig.mixer.update(dt * 0.3); }
    m.mesh.g.position.set(m.pos.x + Math.sin(clock.elapsedTime * 40) * 0.05, m.pos.y, m.pos.z);
    return;
  }
  const speed = def.speed * (m.enraged ? 1.3 : 1) * (m.slowT > 0 ? 0.45 : 1);
  let moving = false;
  m.cd -= dt;

  const goTo = (tx, tz, sp) => {
    const dx = tx - m.pos.x, dz = tz - m.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.3) return true;
    const tr = Math.atan2(dx, dz);
    m.rot += angDiff(m.rot, tr) * Math.min(1, dt * 8);
    m.pos.x += Math.sin(m.rot) * sp * dt; m.pos.z += Math.cos(m.rot) * sp * dt;
    moving = true;
    return false;
  };

  switch (m.state) {
    case 'idle':
      m.t -= dt;
      if (m.t <= 0) {
        m.wanderTo = Math.random() < 0.6 ? [m.home.x + rand(-12, 12), m.home.z + rand(-12, 12)] : null;
        m.t = rand(2, 5);
      }
      if (m.wanderTo) { if (goTo(m.wanderTo[0], m.wanderTo[1], speed * 0.35)) m.wanderTo = null; }
      if (!player.dead && toP < def.aggro) m.state = 'chase';
      break;
    case 'chase':
      if (player.dead || homeD > def.leash) { m.state = 'return'; break; }
      if (m.cd <= 0 && startAttack(m)) break;
      if (toP > def.size + 1.6) goTo(player.pos.x, player.pos.z, speed);
      else m.rot += angDiff(m.rot, Math.atan2(player.pos.x - m.pos.x, player.pos.z - m.pos.z)) * Math.min(1, dt * 6);
      break;
    case 'windup': {
      m.atk.t += dt;
      const k = m.atk.t / m.atk.wind;
      if (m.tele) m.tele.material.opacity = 0.2 + 0.45 * k;
      m.mesh.g.position.y = m.pos.y + (m.atk.a.type === 'leap' ? 0 : -0.15 * Math.sin(k * Math.PI));
      if (k >= 1) resolveAttack(m);
      break;
    }
    case 'charging':
      m.atk.t += dt;
      if (goTo(m.atk.target.x, m.atk.target.z, def.speed * 4) || m.atk.t > 0.8) { m.state = 'recover'; m.t = 1.0; shake = 0.3; }
      break;
    case 'recover':
      m.t -= dt;
      if (m.t <= 0) { m.state = 'chase'; m.cd = rand(0.6, 1.6) * (m.enraged ? 0.6 : 1); }
      break;
    case 'return':
      m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.2 * dt);
      if (goTo(m.home.x, m.home.z, speed * 1.2)) { m.state = 'idle'; m.enraged = false; }
      break;
  }

  // Séparation simple avec le joueur
  const dx = m.pos.x - player.pos.x, dz = m.pos.z - player.pos.z, d = Math.hypot(dx, dz), minD = def.size * 0.9 + 0.5;
  if (d < minD && d > 0.01 && m.state !== 'charging') { m.pos.x = player.pos.x + dx / d * minD; m.pos.z = player.pos.z + dz / d * minD; }

  m.pos.y = Math.max(heightAt(m.pos.x, m.pos.z), WATER - 0.6);
  const g = m.mesh.g;
  g.position.x = m.pos.x; g.position.z = m.pos.z;
  if (m.state !== 'windup') g.position.y = m.pos.y;
  g.rotation.y = m.rot;
  // Animations et affichage seulement pour les monstres assez proches pour être vus
  const camD = m.pos.distanceTo(camera.position);
  g.visible = camD < Math.min(130, scene.fog.far + 10);
  if (m.rig && m.shadowOn !== camD < 45) { m.shadowOn = camD < 45; m.rig.model.traverse((o) => { if (o.isMesh) o.castShadow = m.shadowOn; }); }
  if (m.rig && g.visible) {
    const near = true;
    if (near) animateCreature(m, moving, m.state === 'return' ? speed * 1.2 : (m.state === 'idle' ? speed * 0.35 : speed), dt);
    m.flash -= dt;
    const fs = m.flash > 0, ss = m.slowT > 0;
    const key = (fs ? 1 : 0) + (ss ? 2 : 0) + (m.enraged ? 4 : 0);
    if (key !== m.tintKey) { m.tintKey = key; m.rig.tint(fs, ss, m.enraged); }
  }
  // Barre de vie
  const show = m.hp < m.maxHp && toP < 40;
  m.mesh.hb.visible = show && !def.boss;
  if (show) { m.mesh.fg.scale.x = Math.max(0.001, m.hp / m.maxHp); m.mesh.hb.quaternion.copy(camera.quaternion).premultiply(g.quaternion.clone().invert()); }
}

// ====================================================================
// Mini-carte
// ====================================================================
const mapCv = $('map'), mapCtx = mapCv.getContext('2d');
const mapBg = document.createElement('canvas'); mapBg.width = mapBg.height = 140;
{
  const ctx = mapBg.getContext('2d'), img = ctx.createImageData(140, 140);
  for (let j = 0; j < 140; j++) for (let i = 0; i < 140; i++) {
    const x = (i / 140) * WORLD * 2 - WORLD, z = (j / 140) * WORLD * 2 - WORLD;
    const h = heightAt(x, z);
    let c = ZCOL[zoneAt(x, z)];
    let r = c.r, g = c.g, b = c.b;
    if (h < WATER) { r = 0.25; g = 0.5; b = 0.6; }
    const k = clamp(0.8 + h * 0.012, 0.5, 1.3);
    const o = (j * 140 + i) * 4;
    img.data[o] = r * 255 * k; img.data[o + 1] = g * 255 * k; img.data[o + 2] = b * 255 * k; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
const w2m = (v) => (v + WORLD) / (WORLD * 2) * 140;
function drawMap() {
  mapCtx.drawImage(mapBg, 0, 0);
  // Points d'intérêt : PNJ avec quête, boss
  for (const id in npcs) {
    const n = npcs[id];
    const ch = n.marker.userData.cur;
    if (!ch) continue;
    mapCtx.fillStyle = ch.startsWith('?') ? '#7dff7a' : '#ffd24a';
    mapCtx.fillRect(w2m(n.pos.x) - 2.5, w2m(n.pos.z) - 2.5, 5, 5);
  }
  for (const m of monsters) {
    if (m.dead) continue;
    if (m.def.boss) { mapCtx.fillStyle = '#ff3a2a'; mapCtx.beginPath(); mapCtx.arc(w2m(m.pos.x), w2m(m.pos.z), 4, 0, 7); mapCtx.fill(); }
    else if (m.pos.distanceTo(player.pos) < 50) { mapCtx.fillStyle = '#ff7a6a'; mapCtx.fillRect(w2m(m.pos.x) - 1, w2m(m.pos.z) - 1, 2, 2); }
  }
  // Joueur (flèche)
  const px = w2m(player.pos.x), pz = w2m(player.pos.z);
  mapCtx.save(); mapCtx.translate(px, pz); mapCtx.rotate(-player.rot + Math.PI);
  mapCtx.fillStyle = '#fff'; mapCtx.strokeStyle = '#000';
  mapCtx.beginPath(); mapCtx.moveTo(0, -6); mapCtx.lineTo(4, 4); mapCtx.lineTo(-4, 4); mapCtx.closePath(); mapCtx.fill(); mapCtx.stroke();
  mapCtx.restore();
}

// ====================================================================
// Boucle de jeu
// ====================================================================
const clock = new THREE.Clock();
let shake = 0, started = false, hudTimer = 0, lastZone = '', preview = false;

const WEAPON_GLOW = { neutre: 0, rare: 0x0a3a88, epique: 0x4a1a88, legendaire: 0xa04800 };
function updatePlayer(dt) {
  const p = player, C = CLS();
  if (p.dead) return;
  for (let i = 0; i < 5; i++) p.cds[i] = Math.max(0, p.cds[i] - dt);
  p.invulnT = Math.max(0, (p.invulnT || 0) - dt);
  updateBuffs(dt);
  if (stats().regen) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * stats().regen * dt);
  p.potionCd = Math.max(0, p.potionCd - dt);
  p.comboTimer = Math.max(0, p.comboTimer - dt);
  const busy = p.atk > 0 || p.skillT > 0;
  p.st = Math.min(100, p.st + dt * (busy ? 10 : 22));
  if (clock.elapsedTime - p.lastHurt > 6) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (zoneAt(p.pos.x, p.pos.z) === 'village' ? 0.1 : 0.02) * dt);

  // Déplacement
  let ix = input.mx, iz = input.mz;
  const k = input.keys;
  ix += (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.KeyQ || k.ArrowLeft ? 1 : 0);
  iz += (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.KeyZ || k.ArrowUp ? 1 : 0);
  const mag = Math.min(1, Math.hypot(ix, iz));
  let moving = false;
  const inWater = heightAt(p.pos.x, p.pos.z) < WATER - 0.3;
  const swingDur = () => (p.atk === 3 ? C.swing * 1.4 : C.swing);

  if (p.dashT > 0) {
    p.dashT -= dt;
    p.pos.addScaledVector(p.dashDir, p.dashSpeed * dt);
  } else if (p.dodgeT > 0) {
    p.dodgeT -= dt;
    p.pos.addScaledVector(p.dodgeDir, 22 * dt);
  } else if (p.skillT > 0) {
    p.skillT -= dt;
    if (!p.hitDone && p.skillT < 0.3) { p.hitDone = true; castSpell(p.curSpell); }
  } else if (p.atk > 0) {
    p.atkT += dt;
    const dur = swingDur();
    if (C.kind === 'melee' && p.atkT < 0.12) p.pos.addScaledVector(new THREE.Vector3(Math.sin(p.rot), 0, Math.cos(p.rot)), 5 * dt);
    if (!p.hitDone && p.atkT > dur * 0.45) {
      p.hitDone = true;
      if (C.kind === 'ranged') fireProjectile(p.atk === 3);
      else {
        const reach = C.reach * (p.atk === 3 ? 1.15 : 1);
        for (const m of monsters) {
          if (m.dead) continue;
          const dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z, d = Math.hypot(dx, dz);
          if (d > reach + m.def.size) continue;
          if (Math.abs(angDiff(p.rot, Math.atan2(dx, dz))) > 1.2 && d > m.def.size + 1) continue;
          hitMonster(m, playerDmg() * (p.atk === 3 ? 1.7 : 1), p.atk === 3 || rollCrit());
        }
      }
    }
    if (p.atkT >= dur) {
      p.comboTimer = 0.7;
      if (p.queued) startSwing(); else p.atk = 0;
    }
  } else if (mag > 0.1) {
    const dir = moveDir(ix, iz);
    const sp = (inWater ? 5 : 9) * mag * (1 + stats().speed);
    p.pos.addScaledVector(dir, sp * dt);
    p.rot += angDiff(p.rot, Math.atan2(dir.x, dir.z)) * Math.min(1, dt * 12);
    moving = true;
  }

  pushOut(p.pos, 0.5);
  p.pos.x = clamp(p.pos.x, -WORLD + 12, WORLD - 12);
  p.pos.z = clamp(p.pos.z, -WORLD + 12, WORLD - 12);
  p.pos.y = Math.max(heightAt(p.pos.x, p.pos.z), WATER - 1.2);

  // Animation procédurale
  const g = hunter.g;
  g.position.copy(p.pos);
  g.rotation.y = p.rot;
  const glowHex = WEAPON_GLOW[p.equip.arme?.rarity] ?? [0, 0x112244, 0x223366, 0x442266, 0x663300][Math.min(4, p.weapon)];
  if (hunter.anim) {
    // Personnage animé : on choisit simplement l'animation de déplacement
    if (!(p.atk > 0 || p.skillT > 0 || p.dodgeT > 0)) hunter.play(moving ? hunter.cfg.run : hunter.cfg.idle);
    for (const wm of hunter.weaponMats) wm.emissive.setHex(glowHex);
    return;
  }
  const tt = clock.elapsedTime;
  let armX = -0.15, armZ = 0, arm2X = -0.1, arm2Z = 0;
  if (moving) {
    const s = Math.sin(tt * 14);
    hunter.legL.rotation.x = s * 0.7; hunter.legR.rotation.x = -s * 0.7;
    armX = -0.15 - s * 0.5; arm2X = -0.1 + s * 0.5;
    g.position.y += Math.abs(s) * 0.08;
  } else { hunter.legL.rotation.x *= 0.8; hunter.legR.rotation.x *= 0.8; }
  let snap = false;
  if (p.atk > 0) {
    snap = true;
    const k2 = clamp(p.atkT / swingDur(), 0, 1);
    if (C.kind === 'ranged') {
      // Visée : bras tendus vers l'avant
      if (C.proj === 'arrow') { arm2X = -1.55; armX = -1.5; armZ = lerp(0, 0.5, Math.min(1, k2 * 2)); }
      else { armX = lerp(-0.6, -1.6, Math.min(1, k2 * 2)); arm2X = -1.2; }
    } else if (player.cls === 'voleur') {
      // Coups alternés des deux dagues
      if (p.atk === 2) { arm2X = lerp(-2.0, 0.4, k2); armX = -0.5; } else { armX = lerp(-2.0, 0.4, k2); arm2X = -0.5; }
    } else if (p.atk === 1) { armX = lerp(-2.6, 0.6, k2); }
    else if (p.atk === 2) { armX = -1.4; armZ = lerp(1.4, -1.0, k2); }
    else { armX = lerp(-3.0, 0.8, Math.pow(k2, 0.6)); arm2X = armX * 0.6; }
  } else if (p.skillT > 0) {
    snap = true;
    const t = p.curSpell?.spin ? 'whirl' : p.curSpell?.fx;
    if (t === 'whirl') { armX = -1.5; armZ = 1.2; arm2X = -1.5; arm2Z = -1.2; g.rotation.y = p.rot + (0.6 - p.skillT) * 26; }
    else if (t === 'rain') { armX = -2.4; arm2X = -2.5; }
    else if (t === 'shadow') { armX = 0.6; arm2X = 0.6; g.position.y -= 0.3; }
    else { armX = -2.9; arm2X = -2.9; g.position.y += p.skillT > 0.3 ? (0.6 - p.skillT) * 1.5 : 0; }
  } else if (p.dodgeT > 0) {
    g.position.y -= 0.4;
  }
  const blend = snap ? 1 : 0.2;
  hunter.arm.rotation.x = lerp(hunter.arm.rotation.x, armX, blend);
  hunter.arm.rotation.z = lerp(hunter.arm.rotation.z, armZ, blend);
  hunter.arm2.rotation.x = lerp(hunter.arm2.rotation.x, arm2X, blend);
  hunter.arm2.rotation.z = lerp(hunter.arm2.rotation.z, arm2Z, blend);
  for (const wm of hunter.weaponMats) wm.emissive.setHex(glowHex);
}

// ---------- Effets temporaires (ondes, projectiles visuels, dégâts différés)
const fx = [];
function addFx(dur, upd, end) { fx.push({ t: 0, dur, upd, end }); }
function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.t += dt;
    if (f.upd) f.upd(Math.min(1, f.t / f.dur), dt);
    if (f.t >= f.dur) { fx.splice(i, 1); if (f.end) f.end(); }
  }
}
function shockwave(pos, color = 0xffd27a, radius = 8) {
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
  m.position.set(pos.x, heightAt(pos.x, pos.z) + 0.3, pos.z);
  scene.add(m);
  addFx(0.4, (k) => { m.scale.setScalar(0.5 + k * radius); m.material.opacity = 0.9 * (1 - k); }, () => { scene.remove(m); m.material.dispose(); });
}
function aoe(center, radius, dmg, onHit) {
  for (const m of monsters) {
    if (m.dead || Math.hypot(m.pos.x - center.x, m.pos.z - center.z) > radius + m.def.size) continue;
    hitMonster(m, dmg, rollCrit());
    if (onHit) onHit(m);
  }
}

// ---------- Sorts
const ahead = (d) => player.pos.clone().add(new THREE.Vector3(Math.sin(player.rot) * d, 0, Math.cos(player.rot) * d));
function stunAround(c, r, t) { for (const m of monsters) if (!m.dead && !m.def.boss && Math.hypot(m.pos.x - c.x, m.pos.z - c.z) < r + m.def.size) m.stunT = t; }
function stunBoss(c, r, t) { for (const m of monsters) if (!m.dead && m.def.boss && Math.hypot(m.pos.x - c.x, m.pos.z - c.z) < r + m.def.size) m.stunT = t * 0.4; }
function burst(c, S, mult = S.mult, radius = S.radius) {
  aoe(c, radius, spellDmg(mult), (m) => { if (S.slow) m.slowT = S.slow; });
  if (S.stun) { stunAround(c, radius, S.stun); stunBoss(c, radius, S.stun); }
  shockwave(c, S.color || 0xffffff, radius);
  if (S.pillar) pillar(c, S.pillar);
  if (S.shake || radius > 6) shake = Math.max(shake, S.shake || 0.25);
}
function healPlayer(ratio) {
  const heal = Math.round(player.maxHp * ratio * (1 + stats().healPct));
  player.hp = Math.min(player.maxHp, player.hp + heal);
  dmgNum(player.pos.clone().setY(player.pos.y + 2.5), `+${heal}`, 'heal');
}
function meteorFx(c, delay, color, onLand) {
  const m = new THREE.Group();
  m.add(new THREE.Mesh(fireGeo, fireMat));
  const halo = new THREE.Mesh(fireGeo, fireHaloMat); halo.scale.setScalar(2.2); m.add(halo);
  m.scale.setScalar(2.2);
  const y0 = heightAt(c.x, c.z);
  const ring = new THREE.Mesh(discGeo, teleMat()); ring.material.color.setHex(color); ring.position.set(c.x, y0 + 0.2, c.z); ring.scale.setScalar(2);
  scene.add(m, ring);
  addFx(delay, (k) => { m.position.set(c.x + (1 - k) * 12, y0 + 2 + (1 - k) * 34, c.z - (1 - k) * 6); ring.material.opacity = 0.15 + k * 0.35; },
    () => { scene.remove(m, ring); ring.material.dispose(); onLand(); });
}
function bolt(a, b, color) {
  const d = b.clone().sub(a), len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, len, 5).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(3), transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.copy(a).addScaledVector(d, 0.5); m.lookAt(b);
  scene.add(m);
  addFx(0.3, (k) => { m.material.opacity = 1 - k; m.scale.x = m.scale.y = 1 + Math.sin(k * 30) * 0.6; }, () => { scene.remove(m); m.geometry.dispose(); m.material.dispose(); });
}
function lineHits(from, dir, length, width, fn) {
  for (const m of monsters) {
    if (m.dead) continue;
    const rx = m.pos.x - from.x, rz = m.pos.z - from.z;
    const along = rx * dir.x + rz * dir.z, side = Math.abs(rx * dir.z - rz * dir.x);
    if (along > -1 && along < length && side < width / 2 + m.def.size) fn(m);
  }
}
function dash(S) {
  const p = player, dir = new THREE.Vector3(Math.sin(p.rot), 0, Math.cos(p.rot));
  p.dashDir = dir; p.dashT = 0.28; p.dashSpeed = S.dist / 0.28; p.invulnT = 0.4;
  const from = p.pos.clone();
  addFx(0.2, null, () => lineHits(from, dir, S.dist + 1, S.width, (m) => { hitMonster(m, spellDmg(S.mult), rollCrit()); m.stunT = m.def.boss ? 0.3 : S.stun; }));
  shockwave(p.pos, S.color, 3);
}
function blink(S) {
  const p = player;
  shockwave(p.pos, S.color, 3); pillar(p.pos, S.color);
  p.pos.x += Math.sin(p.rot) * S.dist; p.pos.z += Math.cos(p.rot) * S.dist;
  pushOut(p.pos, 0.5);
  p.pos.y = heightAt(p.pos.x, p.pos.z);
  shockwave(p.pos, S.color, 4);
}
function castSpell(S) {
  const p = player;
  if (!S) return;
  const target = nearestMonster(S.range || 12);
  const at = target ? target.pos.clone() : ahead(8);
  switch (S.fx) {
    case 'nova':
      burst(p.pos, S);
      if (S.heal) healPlayer(S.heal);
      break;
    case 'target': {
      const n = S.count || 1;
      for (let i = 0; i < n; i++) {
        const c = at.clone();
        if (S.scatter) { c.x += rand(-S.scatter, S.scatter); c.z += rand(-S.scatter, S.scatter); }
        const land = () => burst(c, S);
        if (S.leap) {
          const from = p.pos.clone(), to = c.clone().addScaledVector(c.clone().sub(from).setY(0).normalize(), -1.5);
          p.invulnT = 0.5;
          addFx(0.3, (k) => { p.pos.lerpVectors(from, to, k); p.pos.y = heightAt(p.pos.x, p.pos.z) + Math.sin(k * Math.PI) * 4; }, land);
        } else if (S.meteor) meteorFx(c, (S.delay || 0.6) + i * 0.18, S.color, land);
        else { pillar(c, S.color); addFx(S.delay || 0.2, null, land); }
      }
      break;
    }
    case 'multi': {
      const ts = monsters.filter((m) => !m.dead && m.pos.distanceTo(p.pos) < S.range).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos)).slice(0, S.count);
      if (!ts.length) ts.push({ pos: ahead(6) });
      ts.forEach((m, i) => addFx(i * 0.12, null, () => burst(m.pos.clone(), S)));
      break;
    }
    case 'pulses':
      for (let i = 0; i < S.count; i++) addFx(i * S.every + 0.01, null, () => burst(p.pos.clone(), S));
      break;
    case 'buff':
      p.buffs = p.buffs.filter((b) => b.id !== S.id);
      p.buffs.push({ id: S.id, stats: S.buff, t: S.dur, color: S.color, name: S.name });
      recalc();
      shockwave(p.pos, S.color, 5); pillar(p.pos, S.color);
      toast(`${S.icon} ${S.name} (${S.dur} s)`);
      break;
    case 'rain':
      arrowRain(at, S.radius);
      addFx(0.45, null, () => burst(at, S));
      break;
    case 'volley': {
      for (let i = 0; i < S.count; i++) {
        const off = (i / (S.count - 1) - 0.5) * S.spread;
        fireProjectile(false, { angle: off, mult: S.mult, kind: S.proj, noHoming: i !== Math.floor(S.count / 2) });
      }
      break;
    }
    case 'pierce': {
      const dir = new THREE.Vector3(Math.sin(p.rot), 0, Math.cos(p.rot));
      lineHits(p.pos, dir, S.length, S.width, (m) => hitMonster(m, spellDmg(S.mult), rollCrit()));
      const from = p.pos.clone().setY(p.pos.y + 1.5);
      bolt(from, from.clone().addScaledVector(dir, S.length), S.color);
      break;
    }
    case 'chain': {
      let from = p.pos.clone().setY(p.pos.y + 1.6);
      const hit = new Set();
      for (let i = 0; i < S.count; i++) {
        let best = null, bd = i === 0 ? S.range : 12;
        for (const m of monsters) {
          if (m.dead || hit.has(m)) continue;
          const d = m.pos.distanceTo(from);
          if (d < bd) { bd = d; best = m; }
        }
        if (!best) break;
        hit.add(best);
        const to = best.pos.clone().setY(best.pos.y + best.def.size);
        bolt(from, to, S.color);
        hitMonster(best, spellDmg(S.mult) * Math.pow(0.9, i), rollCrit());
        best.stunT = best.def.boss ? 0 : 0.4;
        from = to;
      }
      if (!hit.size) bolt(from, from.clone().add(new THREE.Vector3(Math.sin(p.rot) * 10, 0, Math.cos(p.rot) * 10)), S.color);
      break;
    }
    case 'dance': {
      const ts = monsters.filter((m) => !m.dead && m.pos.distanceTo(p.pos) < S.range).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos)).slice(0, S.count);
      ts.forEach((m, i) => addFx(i * 0.18 + 0.01, null, () => {
        if (m.dead) return;
        const back = m.rot + Math.PI;
        shockwave(p.pos, 0x6a3a9a, 2.5);
        p.pos.set(m.pos.x + Math.sin(back) * (m.def.size + 1.2), m.pos.y, m.pos.z + Math.cos(back) * (m.def.size + 1.2));
        p.rot = Math.atan2(m.pos.x - p.pos.x, m.pos.z - p.pos.z);
        hitMonster(m, spellDmg(S.mult), true);
        if (hunter.anim) hunter.play(hunter.cfg.atk[i % hunter.cfg.atk.length], { once: true, dur: 0.2 });
      }));
      if (!ts.length) blink({ dist: 8, color: 0x6a3a9a });
      break;
    }
  }
}

// Effets temporaires (buffs) : durée, aura autour du héros
const auraMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const aura = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 2.6, 24, 1, true), auraMat);
aura.visible = false; scene.add(aura);
function updateBuffs(dt) {
  const p = player;
  let changed = false;
  for (const b of p.buffs) { b.t -= dt; if (b.t <= 0) changed = true; }
  if (changed) { p.buffs = p.buffs.filter((b) => b.t > 0); recalc(); }
  aura.visible = p.buffs.length > 0;
  if (aura.visible) {
    auraMat.color.setHex(p.buffs[p.buffs.length - 1].color || 0xffffff);
    auraMat.opacity = 0.25 + Math.sin(clock.elapsedTime * 6) * 0.1;
    aura.position.set(p.pos.x, p.pos.y + 1.3, p.pos.z);
    aura.rotation.y += dt * 2;
  }
}

function shadowStep(S) {
  const p = player, t = nearestMonster(16);
  shockwave(p.pos, 0x6a3a9a, 3);
  if (t) {
    const back = t.rot + Math.PI;
    p.pos.set(t.pos.x + Math.sin(back) * (t.def.size + 1.2), 0, t.pos.z + Math.cos(back) * (t.def.size + 1.2));
    p.rot = Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z);
    hitMonster(t, spellDmg(S.mult), true);
  } else {
    p.pos.x += Math.sin(p.rot) * 8; p.pos.z += Math.cos(p.rot) * 8;
  }
  pushOut(p.pos, 0.5);
  p.hitDone = true;
  p.dodgeT = 0; // invulnérable pendant l'animation grâce au skillT
  shockwave(p.pos, 0x6a3a9a, 3);
}

function pillar(pos, color) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 14, 16, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  m.position.set(pos.x, pos.y + 7, pos.z);
  scene.add(m);
  addFx(0.6, (k) => { m.material.opacity = 0.5 * (1 - k); m.scale.x = m.scale.z = 1 + k; }, () => { scene.remove(m); m.geometry.dispose(); m.material.dispose(); });
}

// ---------- Projectiles (flèches, boules de feu)
const arrowGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5).rotateX(Math.PI / 2);
const arrowTipGeo = new THREE.ConeGeometry(0.08, 0.25, 5).rotateX(Math.PI / 2).translate(0, 0, 0.6);
const arrowMat = new THREE.MeshBasicMaterial({ color: 0x6a4a2a }), tipMat = new THREE.MeshBasicMaterial({ color: 0xdddddd });
function makeArrow() { const g = new THREE.Group(); g.add(new THREE.Mesh(arrowGeo, arrowMat), new THREE.Mesh(arrowTipGeo, tipMat)); return g; }
const fireGeo = new THREE.SphereGeometry(0.35, 10, 8);
const fireMat = new THREE.MeshBasicMaterial({ color: 0xffb040 });
const fireHaloMat = new THREE.MeshBasicMaterial({ color: 0xff4a10, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
const projectiles = [];

function fireProjectile(big, opt = null) {
  const p = player, C = CLS();
  const target = opt?.noHoming ? null : nearestMonster(C.range || 20);
  const from = p.pos.clone().add(new THREE.Vector3(Math.sin(p.rot) * 0.8, 1.6, Math.cos(p.rot) * 0.8));
  let mesh;
  const kind = opt?.kind || C.proj;
  if (kind === 'fire') {
    mesh = new THREE.Group();
    mesh.add(new THREE.Mesh(fireGeo, fireMat));
    const halo = new THREE.Mesh(fireGeo, fireHaloMat); halo.scale.setScalar(1.8); mesh.add(halo);
    if (big) mesh.scale.setScalar(1.5);
  } else mesh = makeArrow();
  mesh.position.copy(from);
  scene.add(mesh);
  if (kind === 'dagger') mesh.scale.setScalar(0.8);
  const ang = p.rot + (opt?.angle || 0);
  const dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang));
  projectiles.push({
    mesh, pos: from, dir, target, life: 1.6, speed: kind === 'fire' ? 28 : 45,
    dmg: opt ? spellDmg(opt.mult) : playerDmg() * (big ? 1.6 : 1), crit: big || rollCrit(), splash: opt ? 0 : (C.splash || 0),
  });
}
function explode(pr) {
  if (pr.splash) {
    for (const m of monsters) if (!m.dead && m !== pr.hit && m.pos.distanceTo(pr.pos) < pr.splash + m.def.size) hitMonster(m, pr.dmg * 0.6, false);
    shockwave(pr.pos, 0xff7a20, pr.splash);
  }
  scene.remove(pr.mesh);
}
function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.life -= dt;
    if (pr.target && !pr.target.dead) {
      const aim = pr.target.pos.clone().setY(pr.target.pos.y + pr.target.def.size * 0.9).sub(pr.pos).normalize();
      pr.dir.lerp(aim, Math.min(1, dt * 12)).normalize();
    }
    pr.pos.addScaledVector(pr.dir, pr.speed * dt);
    pr.mesh.position.copy(pr.pos);
    pr.mesh.lookAt(pr.pos.clone().add(pr.dir));
    let done = pr.life <= 0 || pr.pos.y < heightAt(pr.pos.x, pr.pos.z);
    for (const m of monsters) {
      if (done || m.dead) continue;
      const cy = m.pos.y + m.def.size * 0.9;
      if (Math.hypot(pr.pos.x - m.pos.x, pr.pos.y - cy, pr.pos.z - m.pos.z) < m.def.size + 0.5) {
        hitMonster(m, pr.dmg, pr.crit); pr.hit = m; done = true;
      }
    }
    if (done) { explode(pr); projectiles.splice(i, 1); }
  }
}
function arrowRain(center, radius) {
  for (let i = 0; i < 18; i++) {
    const a = makeArrow();
    const x = center.x + rand(-radius, radius) * 0.8, z = center.z + rand(-radius, radius) * 0.8, y0 = heightAt(x, z);
    a.rotation.x = Math.PI / 2; // pointe vers le bas
    scene.add(a);
    const delay = rand(0, 0.15);
    addFx(0.45, (k) => { const kk = clamp((k * 0.45 - delay) / 0.3, 0, 1); a.position.set(x, y0 + 14 * (1 - kk) + 0.3, z); }, () => scene.remove(a));
  }
}

function updateInteract() {
  interactTarget = null;
  let best = 4.5;
  for (const id in npcs) {
    const d = npcs[id].pos.distanceTo(player.pos);
    if (d < best) { best = d; interactTarget = { kind: 'npc', ref: npcs[id] }; }
  }
  if (!interactTarget) {
    best = 2.6;
    for (const p of pickups) {
      if (!p.active) continue;
      const d = p.mesh.position.distanceTo(player.pos);
      if (d < best) { best = d; interactTarget = { kind: 'item', ref: p }; }
    }
  }
  if (!interactTarget) {
    best = 3.2;
    for (const n of nodes) {
      if (!n.active) continue;
      const d = n.g.position.distanceTo(player.pos);
      if (d < best) { best = d; interactTarget = { kind: 'node', ref: n }; }
    }
  }
  const b = $('bInteract');
  if (interactTarget && !player.dead) {
    b.classList.remove('hidden');
    const it = interactTarget;
    b.textContent = it.kind === 'npc' ? `Parler à ${it.ref.name}` : it.kind === 'node' ? `${it.ref.N.verb} : ${it.ref.N.name}` : `Ramasser ${ITEMS[it.ref.id].name}`;
  } else b.classList.add('hidden');
}

function updateMarkers() {
  for (const id in npcs) {
    const n = npcs[id];
    if (QUESTS.some((q) => q.turnin === id && qReady(q))) setMarker(n.marker, '?', '#7dff7a');
    else if (QUESTS.some((q) => q.giver === id && qAvailable(q))) setMarker(n.marker, '!', '#ffd24a');
    else setMarker(n.marker, '', '');
  }
}

function updateHud() {
  const p = player;
  $('lvl').textContent = p.level;
  $('hpF').style.width = (p.hp / p.maxHp * 100) + '%';
  $('hpT').textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
  $('stF').style.width = p.st + '%';
  $('xpF').style.width = (p.xp / xpNext(p.level) * 100) + '%';
  $('gold').textContent = `${p.gold} 🪙`;
  rpgUI.updateSpells();
  const zn = zoneAt(p.pos.x, p.pos.z);
  if (zn !== lastZone) {
    lastZone = zn;
    $('zoneName').textContent = ZONES[zn].name;
    if (started) toast(`${ZONES[zn].name} — ${ZONES[zn].hint}`);
  }
  // Barre de boss
  const boss = monsters.find((m) => m.def.boss && !m.dead && m.state !== 'idle' && m.state !== 'return' && m.pos.distanceTo(p.pos) < 50);
  $('boss').classList.toggle('hidden', !boss);
  if (boss) { $('bossName').textContent = `${boss.def.name} — niv. ${boss.def.lvl}${boss.enraged ? ' (furie)' : ''}`; $('bossF').style.width = (boss.hp / boss.maxHp * 100) + '%'; }
}

function updateCamera(dt) {
  // La caméra suit doucement l'orientation du joueur quand on ne la touche pas
  if (camId === null && Math.hypot(input.mx, input.mz) > 0.2 && Math.abs(input.mz) < 0.6 && player.atk === 0) {
    camYaw += angDiff(camYaw, player.rot + Math.PI) * dt * 0.8 * Math.abs(input.mx);
  }
  const target = player.pos.clone().add(new THREE.Vector3(0, 1.8, 0));
  // La caméra se rapproche quand un bâtiment ou un gros rocher la sépare du joueur
  const sx = Math.sin(camYaw) * Math.cos(camPitch), sz = Math.cos(camYaw) * Math.cos(camPitch);
  let free = camDist;
  for (let i = 1; i <= 14; i++) {
    const d = (i / 14) * camDist, px = target.x + sx * d, pz = target.z + sz * d;
    if (blockedAt(px, pz)) { free = Math.max(2.5, d - 1.2); break; }
  }
  camDistCur += (free - camDistCur) * Math.min(1, dt * (free < camDistCur ? 12 : 2.5));
  const cx = target.x + sx * camDistCur;
  const cz = target.z + sz * camDistCur;
  let cy = target.y + Math.sin(camPitch) * camDistCur;
  cy = Math.max(cy, heightAt(cx, cz) + 1.2);
  camera.position.set(cx, cy, cz);
  if (shake > 0) { shake -= dt; camera.position.x += rand(-1, 1) * shake * 0.6; camera.position.y += rand(-1, 1) * shake * 0.6; }
  camera.lookAt(target);
}

// Ciel, eau, herbe, particules, décor : tout ce qui vit autour du joueur
let zoneT = 0, zoneW = zoneWeights(0, 8);
function updateWorldFx(dt) {
  const t = clock.elapsedTime, P = player.pos;
  matShared.uTime.value = t;
  zoneT -= dt;
  if (zoneT <= 0) {
    zoneT = 0.25;
    const w = zoneWeights(P.x, P.z), v = 1 - smooth(25, 45, Math.hypot(P.x, P.z));
    zoneW = { village: v };
    for (const k in w) zoneW[k] = w[k] * (1 - v);
  }
  env.update(dt, camera, P, zoneW);
  // Liseré des personnages : couleur du soleil, plus froid la nuit
  matShared.uRimColor.value.copy(env.sunColor).lerp(new THREE.Color(0x8aa8ff), env.night);
  matShared.uRimStrength.value = 0.35 + env.night * 0.3;
  water.update(t, env);
  grass.update(t, P, env);
  particles.update(dt, t, P, zoneW, env, P.y);
  if (nature) nature.update(dt, camera);
  if (village) village.update(t, env, P);
}

function tick() {
  renderer.info.reset();
  const dt = Math.min(0.05, clock.getDelta());
  if (started && !uiOpen) {
    updatePlayer(dt);
    for (const m of monsters) updateMonster(m, dt);
    for (const p of pickups) {
      if (!p.active) { p.t -= dt; if (p.t <= 0) { p.active = true; p.mesh.visible = true; } continue; }
      p.mesh.rotation.y += dt * 2; p.mesh.position.y = p.base + Math.sin(clock.elapsedTime * 3 + p.base) * 0.2;
    }
    updateFx(dt);
    updateProjectiles(dt);
    updateDrops(dt);
    updateNodes(dt);
    updateInteract();
    hudTimer -= dt;
    if (hudTimer <= 0) { hudTimer = 0.1; updateHud(); updateMarkers(); drawMap(); }
  }
  if (hunter.mixer) hunter.mixer.update(dt);
  updateVillagers(dt);
  if (preview) updatePreview(dt); else updateCamera(dt);
  updateWorldFx(dt);
  updateDmgNums(dt);
  post.render();
  post.adapt(dt);
  requestAnimationFrame(tick);
}

// ====================================================================
// Écran de choix de classe (le héros tourne sur lui-même au village)
// ====================================================================
let selCls = 'guerrier';
function updatePreview(dt) {
  const g = hunter.g;
  g.rotation.y += dt * 0.6;
  if (hunter.anim) hunter.play(hunter.cfg.idle);
  else {
    hunter.legL.rotation.x = hunter.legR.rotation.x = 0;
    hunter.arm.rotation.set(-0.15 + Math.sin(clock.elapsedTime * 2) * 0.05, 0, 0);
    hunter.arm2.rotation.set(-0.1, 0, 0);
  }
  const P = player.pos, portrait = innerHeight > innerWidth;
  g.position.copy(P);
  camera.position.set(P.x, P.y + (portrait ? 2.6 : 1.9), P.z + (portrait ? 7.5 : 5.2));
  camera.lookAt(P.x - (portrait ? 0 : 1.7), P.y + (portrait ? 0.2 : 1.15), P.z);
}
function renderClassList() {
  $('classList').innerHTML = Object.entries(CLASSES).map(([id, c]) => {
    const bars = Object.entries(c.stats).map(([k, v]) => `<div class="st"><span>${k}</span><i style="width:${v * 20}%"></i></div>`).join('');
    return `<div class="cc ${id === selCls ? 'sel' : ''}" data-id="${id}">
      <div class="ci">${c.icon}</div>
      <div class="cb"><b>${c.name}</b><small>${c.role}</small>
        ${id === selCls ? `<p>${c.desc}</p><div class="sk"><b>5 sorts :</b> ${SPELLS[id].map((sp) => `${sp.icon} ${sp.name}`).join(' · ')}</div><div class="stats">${bars}</div>` : ''}
      </div></div>`;
  }).join('');
  for (const el of document.querySelectorAll('.cc')) el.onclick = () => { selCls = el.dataset.id; setHeroModel(selCls); renderClassList(); };
}
function showClassSelect() {
  started = false; preview = true; uiOpen = true;
  selCls = player.cls || 'guerrier';
  player.pos.set(0, heightAt(0, 8), 8);
  setHeroModel(selCls);
  $('hud').classList.add('hidden');
  $('classSel').classList.remove('hidden');
  renderClassList();
}
function startGame() {
  preview = false; uiOpen = false; started = true;
  $('classSel').classList.add('hidden');
  $('hud').classList.remove('hidden');
  player.rot = Math.PI; camYaw = Math.PI;
  recalc();
  rpgUI.refreshSpells(); rpgUI.updateBadges();
  giveStarter();
  updatePotions(); renderTracker();
  if (!Object.keys(Q).length) setTimeout(() => toast("Parlez à l'Ancienne Maëlle (❗) au centre du village"), 600);
}
$('bStart').onclick = () => {
  const changed = player.cls && player.cls !== selCls;
  player.cls = selCls;
  player.maxHp = maxHpFor(player.level); player.hp = player.maxHp;
  player.cds = [0, 0, 0, 0, 0];
  save();
  startGame();
  if (changed) toast(`Vous êtes maintenant ${CLS().name}`);
};
$('bPlay').onclick = () => {
  $('title').classList.add('hidden');
  const el = document.documentElement;
  if (matchMedia('(pointer:coarse)').matches && el.requestFullscreen) {
    el.requestFullscreen().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  }
  if (player.cls) startGame(); else showClassSelect();
};

// Qualité graphique : Bas (téléphones modestes) → Moyen → Ultra. Le choix est mémorisé.
const GFX_NAMES = { low: 'Bas', medium: 'Moyen', high: 'Ultra' };
$('bGfx').addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation();
  const order = ['low', 'medium', 'high'];
  const next = order[(order.indexOf(QUALITY) + 1) % 3];
  try { localStorage.setItem('echo-gfx', next); } catch (err) { /* stockage indisponible */ }
  save();
  toast(`Graphismes : ${GFX_NAMES[next]} — rechargement…`);
  setTimeout(() => location.reload(), 700);
});
$('bGfx').textContent = `⚙️ ${GFX_NAMES[QUALITY] || ''}`;

// Accès debug pour les tests automatisés
window.__game = {
  player, monsters, Q, npcs, QUESTS, completeQuest, gainXp, env, post, renderer, worldReady, quality: QUALITY, cast, castSpell, rpgUI, spawnDrop,
  setCam(yaw, pitch, dist) { camYaw = yaw; if (pitch !== undefined) camPitch = pitch; if (dist !== undefined) camDist = dist; },
  tp(x, z) { player.pos.set(x, heightAt(x, z), z); },
  stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, pr: post.pixelRatio(), nature: nature?.stats() }),
};
// ?auto=mage&pos=x,z&yaw=… : démarre directement (tests et captures d'écran)
if (params.has('auto')) {
  $('title').classList.add('hidden');
  player.cls = params.get('auto') || player.cls || 'guerrier';
  player.maxHp = maxHpFor(player.level); player.hp = player.maxHp;
  setHeroModel(player.cls);
  startGame();
  if (params.has('pos')) { const [x, z] = params.get('pos').split(',').map(Number); window.__game.tp(x, z); }
  if (params.has('yaw')) camYaw = +params.get('yaw');
}

requestAnimationFrame(tick);
