// Logique du jeu de rôle : statistiques du personnage, objets, butin, sac, forge, talents.
// Tout opère sur l'objet `player` de main.js (champs equip, bag, mats, talents, buffs).
import {
  RARITY, RARITY_ORDER, AFFIXES, SLOTS, WEAPON_BASE, BASE_NAMES, SUFFIXES, PREFIXES, LEGEND_NAMES,
  STARTER_LEGENDARY, STARTER_STATS, MATERIALS, MONSTER_MATS, RECIPES, CATALYSTS, DROP_ODDS, TALENT_TREES,
} from './data.js';

export const BAG_SIZE = 36;
const rand = (a, b) => a + Math.random() * (b - a);
const irand = (a, b) => Math.floor(rand(a, b + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// Valeurs par défaut des nouveaux champs (anciennes sauvegardes comprises)
export function initRpg(player) {
  player.equip ||= {};
  player.bag ||= [];
  player.mats ||= {};
  player.talents ||= {};
  player.buffs = [];
  player.cds ||= [0, 0, 0, 0, 0];
  player.uid ||= 1;
  player.lastCheat = -999;
}

// ---------------------------------------------------------------- Statistiques
const TALENT_BY_ID = {};
for (const tr of TALENT_TREES) tr.talents.forEach((t, i) => { TALENT_BY_ID[t.id] = { ...t, tree: tr.id, tier: i }; });

export function computeStats(player, cls) {
  const s = {
    atk: 0, hp: 0, armor: 0, crit: cls.crit || 0.1, critDmg: 0.6, lifesteal: cls.lifesteal || 0, cdr: 0, speed: 0, spell: 0, mf: 0,
    dmgPct: 0, hpPct: 0, regen: 0, execute: 0, cheatDeath: 0, freeCast: 0, healPct: 0, dodgeCost: 0,
  };
  for (const slot in player.equip) {
    const it = player.equip[slot];
    if (it) for (const k in it.stats) s[k] = (s[k] || 0) + it.stats[k];
  }
  for (const id in player.talents) {
    const t = TALENT_BY_ID[id], r = player.talents[id];
    if (t) for (const k in t.per) s[k] = (s[k] || 0) + t.per[k] * r;
  }
  for (const b of player.buffs) for (const k in b.stats) s[k] = (s[k] || 0) + b.stats[k];
  s.hp = Math.round((cls.hp + cls.hpLvl * (player.level - 1) + s.hp) * (1 + s.hpPct));
  s.cdr = Math.min(0.6, s.cdr);
  s.crit = Math.min(0.85, s.crit);
  s.dodgeCost = Math.min(0.6, s.dodgeCost);
  s.reduction = s.armor / (s.armor + 100); // part des dégâts absorbée par l'armure
  return s;
}

// ---------------------------------------------------------------- Objets
export function rollRarity(odds, mf = 0) {
  const w = odds.map((v, i) => v * (1 + mf * i * 1.5));
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return RARITY_ORDER[i]; }
  return 'neutre';
}

function itemName(slot, rarity, cls) {
  const base = slot === 'arme' ? WEAPON_BASE[cls][0] : pick(BASE_NAMES[slot]);
  if (rarity === 'neutre') return base;
  if (rarity === 'rare') return `${base} ${pick(SUFFIXES)}`;
  if (rarity === 'epique') return `${base} ${pick(PREFIXES)} ${pick(SUFFIXES)}`;
  return `${pick(LEGEND_NAMES)}`;
}

export function makeItem(player, { slot, rarity, ilvl, cls, name, stats, lore }) {
  const R = RARITY[rarity], m = R.mult * rand(0.92, 1.08);
  const st = {};
  if (stats) Object.assign(st, stats);
  else {
    if (slot === 'arme') st.atk = (5 + ilvl * 2.4) * m;
    if (slot === 'casque') { st.armor = (4 + ilvl * 1.2) * m; st.hp = ilvl * 4 * m; }
    if (slot === 'plastron') { st.armor = (7 + ilvl * 2) * m; st.hp = ilvl * 6 * m; }
    if (slot === 'gants') { st.armor = (3 + ilvl) * m; st.crit = 0.02 * m; }
    if (slot === 'bottes') { st.armor = (3 + ilvl) * m; st.speed = 0.03 * m; }
    if (slot === 'anneau') st.crit = 0.03 * m;
    if (slot === 'amulette') { st.spell = 0.06 * m; st.hp = ilvl * 3 * m; }
    const n = irand(R.affixes[0], R.affixes[1]);
    const pool = Object.keys(AFFIXES).filter((k) => !(k in st));
    for (let i = 0; i < n && pool.length; i++) {
      const k = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      const [a, b] = AFFIXES[k];
      st[k] = rand(a, b) * R.mult * (k === 'hp' || k === 'armor' ? Math.max(3, ilvl) : 1);
    }
    if (rarity === 'legendaire') st.dmgPct = (st.dmgPct || 0) + 0.1;
  }
  for (const k in st) st[k] = k === 'atk' || k === 'hp' || k === 'armor' ? Math.round(st[k]) : Math.round(st[k] * 1000) / 1000;
  const icon = slot === 'arme' ? WEAPON_BASE[cls][1] : SLOTS[slot].icon;
  const base = slot === 'arme' ? WEAPON_BASE[cls][0] : SLOTS[slot].name;
  return { uid: player.uid++, slot, rarity, ilvl, name: name || itemName(slot, rarity, cls), base, icon, stats: st, lore: lore || '' };
}

// Puissance approximative d'un objet (pour comparer et trier)
export function itemScore(it) {
  const s = it.stats, w = { atk: 3, hp: 0.25, armor: 0.8, crit: 120, critDmg: 50, lifesteal: 150, cdr: 120, speed: 80, spell: 70, mf: 30, dmgPct: 160 };
  let v = 0;
  for (const k in s) v += (w[k] || 0) * s[k];
  return Math.round(v);
}

export function starterLegendary(player, cls) {
  const L = STARTER_LEGENDARY[cls];
  return makeItem(player, { slot: 'arme', rarity: 'legendaire', ilvl: 10, cls, name: L.name, lore: L.lore, stats: { ...STARTER_STATS } });
}

// ---------------------------------------------------------------- Sac & équipement
export function addItem(player, it) {
  if (player.bag.length >= BAG_SIZE) return false;
  player.bag.push(it);
  return true;
}
export function addMats(player, mats) {
  for (const k in mats) if (mats[k] > 0) player.mats[k] = (player.mats[k] || 0) + mats[k];
}
export function equip(player, uid) {
  const i = player.bag.findIndex((x) => x.uid === uid);
  if (i < 0) return;
  const it = player.bag[i], old = player.equip[it.slot];
  player.bag.splice(i, 1);
  if (old) player.bag.splice(i, 0, old);
  player.equip[it.slot] = it;
}
export function unequip(player, slot) {
  const it = player.equip[slot];
  if (!it || player.bag.length >= BAG_SIZE) return false;
  delete player.equip[slot];
  player.bag.push(it);
  return true;
}
// Recycler : détruit l'objet et rend des éclats arcaniques
export function salvage(player, uid) {
  const i = player.bag.findIndex((x) => x.uid === uid);
  if (i < 0) return 0;
  const n = RARITY[player.bag[i].rarity].salvage;
  player.bag.splice(i, 1);
  addMats(player, { eclat: n });
  return n;
}

// ---------------------------------------------------------------- Butin des monstres
export function rollLoot(player, type, def, cls, mf) {
  const mats = {};
  for (const [id, chance, a, b] of MONSTER_MATS[type] || []) if (Math.random() < chance * (1 + mf * 0.5)) mats[id] = irand(a, b);
  const items = [];
  const slots = Object.keys(SLOTS);
  const ilvl = Math.max(1, def.lvl + irand(-1, 1));
  if (def.boss) {
    const n = 2 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) items.push(makeItem(player, { slot: pick(slots), rarity: rollRarity(DROP_ODDS.boss, mf), ilvl: ilvl + 1, cls }));
  } else if (Math.random() < 0.2 * (1 + mf)) {
    items.push(makeItem(player, { slot: pick(slots), rarity: rollRarity(DROP_ODDS.normal, mf + def.lvl * 0.02), ilvl, cls }));
  }
  if (Math.random() < 0.08) mats.eclat = (mats.eclat || 0) + 1;
  return { items, mats };
}

// ---------------------------------------------------------------- Forge
export function canAfford(player, cost, gold = 0) {
  if (player.gold < gold) return false;
  for (const k in cost) if ((player.mats[k] || 0) < cost[k]) return false;
  return true;
}
export function craft(player, recipeId, catalystId, cls) {
  const r = RECIPES.find((x) => x.id === recipeId), C = CATALYSTS[catalystId] || CATALYSTS.aucun;
  if (!r) return { error: 'Recette inconnue' };
  const cost = { ...r.cost };
  if (!r.potion) for (const k in C.cost) cost[k] = (cost[k] || 0) + C.cost[k];
  if (!canAfford(player, cost, r.gold)) return { error: 'Matériaux ou or insuffisants' };
  if (!r.potion && player.bag.length >= BAG_SIZE) return { error: 'Sac plein' };
  for (const k in cost) player.mats[k] -= cost[k];
  player.gold -= r.gold;
  if (r.potion) { player.potions += r.potion; return { potion: r.potion }; }
  const s = computeStats(player, { crit: 0, hp: 0, hpLvl: 0 });
  const it = makeItem(player, { slot: r.slot, rarity: rollRarity(C.odds, s.mf * 0.5), ilvl: player.level + 1, cls });
  player.bag.push(it);
  return { item: it };
}

// ---------------------------------------------------------------- Talents
export const talentPointsTotal = (player) => player.level; // 1 point par niveau
export function talentPointsSpent(player, tree) {
  let n = 0;
  for (const tr of TALENT_TREES) if (!tree || tr.id === tree) for (const t of tr.talents) n += player.talents[t.id] || 0;
  return n;
}
export const talentPointsFree = (player) => talentPointsTotal(player) - talentPointsSpent(player);
export function talentState(player, treeId, idx) {
  const tr = TALENT_TREES.find((x) => x.id === treeId), t = tr.talents[idx];
  const rank = player.talents[t.id] || 0, need = idx * 3, have = talentPointsSpent(player, treeId);
  return { t, rank, locked: have < need, need, maxed: rank >= t.max, can: have >= need && rank < t.max && talentPointsFree(player) > 0 };
}
export function learnTalent(player, treeId, idx) {
  const st = talentState(player, treeId, idx);
  if (!st.can) return false;
  player.talents[st.t.id] = st.rank + 1;
  return true;
}
export function resetTalents(player) { player.talents = {}; }

export { MATERIALS, RARITY, RARITY_ORDER, SLOTS, RECIPES, CATALYSTS, TALENT_TREES };
