// Monstres et villageois animés (packs CC0 de Quaternius : Ultimate Animated Animals, Easy Enemy,
// Animated Dinosaurs, Ultimate Modular Men/Women).
// Chaque monstre a sa propre copie du squelette, des matériaux recolorés (givre, braise, mousse…)
// et un petit automate d'animations piloté par l'IA (repos, marche, course, attaque, mort).
import * as THREE from './lib/three.module.min.js';
import { loadGLB, cloneSkinned, fitSize } from './assets.js';
import { rimModel } from './gfx/materials.js';

// file : modèle ; len : longueur du corps en multiples de def.size ; anims : nom des clips
// tint : couleurs par nom de matériau ; glow : matériaux lumineux (couleur, intensité)
export const CREATURES = {
  sanglier: {
    file: 'Bull', len: 2.6,
    anims: { idle: 'Idle', walk: 'Walk', run: 'Gallop', attack: 'Attack_Headbutt', death: 'Death', hit: 'Idle_HitReact_Left' },
    tint: { Main: 0x4a3222, Main_Light: 0x7a5a3a, Muzzle: 0x2a1c14, Horns: 0xe8dcc0, Hooves: 0x1a1410 },
  },
  loup: {
    file: 'Wolf', len: 2.4,
    anims: { idle: 'Idle', walk: 'Walk', run: 'Gallop', attack: 'Attack', death: 'Death', hit: 'Idle_HitReact_Left' },
    tint: { Main: 0xb8c8e0, Main_Light: 0xf0f6ff, Nose: 0x22283a },
    glow: { Eyes_Black: [0x4ad8ff, 2.5] },
  },
  crapaud: {
    file: 'Frog', len: 2.3,
    anims: { idle: 'Frog_Idle', walk: 'Frog_Jump', run: 'Frog_Jump', attack: 'Frog_Attack', death: 'Frog_Death' },
    tint: { Green: 0x3f6a32, Yellow: 0xb8d24a, Red: 0x6a2a4a },
    glow: { Yellow: [0x9aff3a, 0.35] },
  },
  salamandre: {
    file: 'Velociraptor', len: 2.6,
    anims: { idle: 'Velociraptor_Idle', walk: 'Velociraptor_Walk', run: 'Velociraptor_Run', attack: 'Velociraptor_Attack', death: 'Velociraptor_Death' },
    tint: { Brown: 0x2a1814, LightBrown: 0x6a2008, Black: 0x0a0605 },
    glow: { LightBrown: [0xff5a10, 1.1], Brown: [0x3a0a00, 0.4] },
  },
  ronceroc: {
    file: 'Stegosaurus', len: 3.4,
    anims: { idle: 'Stegosaurus_Idle', walk: 'Stegosaurus_Walk', run: 'Stegosaurus_Run', attack: 'Stegosaurus_Attack', death: 'Stegosaurus_Death', jump: 'Stegosaurus_Jump' },
    tint: { DarkBrown: 0x2e2c26, LightBrown: 0x5a5444, Brown: 0x221a14 },
    glow: { Brown: [0x6aff4a, 0.45] },
  },
  pyrocorne: {
    file: 'Triceratops', len: 3.3,
    anims: { idle: 'Triceratops_Idle', walk: 'Triceratops_Walk', run: 'Triceratops_Run', attack: 'Triceratops_Attack', death: 'Triceratops_Death', jump: 'Triceratops_Jump' },
    tint: { Purple: 0x1e1614, LightBrown: 0x5a1c08, Brown: 0x140c0a },
    glow: { Purple: [0xff2a00, 0.1], LightBrown: [0xff6a10, 1.3] },
  },
};

function prepare(gltf) {
  const clips = {};
  for (const a of gltf.animations) clips[a.name.split('|').pop()] = a;
  return { scene: gltf.scene, clips };
}

export function preloadCreatures() {
  return Promise.all(Object.values(CREATURES).map((c) => loadGLB(`models/creatures/${c.file}.glb`)));
}

// Monte le modèle animé dans le groupe `g` du monstre. Renvoie le contrôleur d'animation.
export async function attachCreature(type, def, g) {
  const C = CREATURES[type];
  const src = prepare(await loadGLB(`models/creatures/${C.file}.glb`));
  const model = cloneSkinned(src.scene);
  const mats = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    o.material = o.material.clone();
    const n = o.material.name;
    if (C.tint?.[n] !== undefined) o.material.color.setHex(C.tint[n]);
    if (C.glow?.[n]) { o.material.emissive.setHex(C.glow[n][0]); o.material.emissiveIntensity = C.glow[n][1]; }
    o.material.roughness = 0.75; o.material.metalness = 0;
    o.material.userData.baseEmissive = o.material.emissive.clone();
    o.material.userData.baseEI = o.material.emissiveIntensity;
    mats.push(o.material);
  });
  fitSize(model, def.size * C.len, 'length');
  rimModel(model, def.boss ? 0.8 : 0.6);
  g.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const A = C.anims;
  let cur = null, curName = '';
  function play(key, { once = false, dur = 0, fade = 0.18, speed = 1 } = {}) {
    const clip = src.clips[A[key]];
    if (!clip) return;
    if (!once && curName === key) { cur.timeScale = speed; return; }
    const a = mixer.clipAction(clip);
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    a.timeScale = dur ? clip.duration / dur : speed;
    a.fadeIn(fade).play();
    if (cur && cur !== a) cur.fadeOut(fade);
    cur = a; curName = key;
  }
  play('idle', { fade: 0 });
  mixer.update(Math.random() * 2);

  const tmp = new THREE.Color();
  return {
    mixer, play, model,
    // Flash rouge quand il est touché, bleu quand il est ralenti, rougeoiement en furie
    tint(flash, slow, enraged) {
      for (const m of mats) {
        if (flash) { m.emissive.setHex(0xff3a1a); m.emissiveIntensity = 1.2; }
        else if (slow) { m.emissive.setHex(0x3a7aff); m.emissiveIntensity = 0.6; }
        else {
          m.emissive.copy(m.userData.baseEmissive); m.emissiveIntensity = m.userData.baseEI;
          if (enraged) { m.emissive.lerp(tmp.setHex(0xff2a00), 0.5); m.emissiveIntensity = Math.max(0.6, m.userData.baseEI * 1.4); }
        }
      }
    },
    get state() { return curName; },
  };
}

// Choisit l'animation d'après l'état de l'IA (appelé à chaque image)
export function animateCreature(m, moving, speed, dt) {
  const r = m.rig;
  if (!r) return;
  if (m.dead) return;
  const s = m.state;
  if (s === 'windup') {
    if (r.state !== 'attack') r.play('attack', { once: true, dur: m.atk.wind + 0.25, fade: 0.1 });
  } else if (s === 'charging') r.play('run', { speed: 1.6 });
  else if (moving) {
    const fast = speed > 4.5;
    r.play(fast ? 'run' : 'walk', { speed: fast ? speed / 7 + 0.4 : Math.max(0.6, speed / 3) });
  } else if (s !== 'recover' || r.state !== 'attack') r.play('idle');
  r.mixer.update(dt);
}

// --- Villageois (PNJ)
export const VILLAGERS = {
  maelle: { file: 'Witch', h: 2.5 },
  brann: { file: 'Farmer', h: 2.75 },
  lysa: { file: 'Medieval_F', h: 2.55 },
  tavin: { file: 'Adventurer_M', h: 2.75 },
  orla: { file: 'Adventurer_F', h: 2.6 },
};
// Villageois de passage (sans dialogue) : ils flânent entre deux points
export const WANDERERS = [
  { file: 'King', h: 2.8, path: [[-6, 14], [6, 18], [10, 4], [-6, 2]] },
  { file: 'Farmer', h: 2.7, path: [[18, 22], [26, 10], [12, 20]], tint: 0x6a8a4a },
];

export async function makeVillager(file, h, tint) {
  const gltf = await loadGLB(`models/npc/${file}.glb`);
  const model = cloneSkinned(gltf.scene);
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    o.material = o.material.clone();
    o.material.roughness = 0.8; o.material.metalness = 0;
    if (tint && /Blue|Green/.test(o.material.name)) o.material.color.setHex(tint);
  });
  fitSize(model, h, 'height');
  rimModel(model, 0.5);
  const mixer = new THREE.AnimationMixer(model);
  const clips = Object.fromEntries(gltf.animations.map((a) => [a.name, a]));
  let cur = null, curName = '';
  function play(name, { once = false, fade = 0.25, then = null } = {}) {
    if (!clips[name] || (!once && curName === name)) return;
    const a = mixer.clipAction(clips[name]);
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once;
    a.fadeIn(fade).play();
    if (cur && cur !== a) cur.fadeOut(fade);
    cur = a; curName = name;
    if (once && then) setTimeout(() => { if (curName === name) play(then); }, clips[name].duration * 1000 - fade * 1000);
  }
  play('Idle', { fade: 0 });
  mixer.update(Math.random() * 3);
  return { model, mixer, play, get state() { return curName; } };
}
