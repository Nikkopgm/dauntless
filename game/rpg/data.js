// Données du système de jeu de rôle : raretés, sorts (5 par classe), talents, objets,
// matériaux, points de récolte, recettes de forge, armes légendaires de départ.

// ---------------------------------------------------------------- Raretés
export const RARITY = {
  neutre: { name: 'Neutre', color: '#d8d2c4', hex: 0xd8d2c4, mult: 1, affixes: [0, 1], salvage: 1, sell: 4 },
  rare: { name: 'Rare', color: '#4aa8ff', hex: 0x4aa8ff, mult: 1.3, affixes: [2, 2], salvage: 3, sell: 12 },
  epique: { name: 'Épique', color: '#b86aff', hex: 0xb86aff, mult: 1.7, affixes: [3, 3], salvage: 7, sell: 35 },
  legendaire: { name: 'Légendaire', color: '#ff9a1a', hex: 0xff9a1a, mult: 2.4, affixes: [4, 5], salvage: 15, sell: 120 },
};
export const RARITY_ORDER = ['neutre', 'rare', 'epique', 'legendaire'];

// ---------------------------------------------------------------- Statistiques
// Libellés et format d'affichage des statistiques d'objets et du personnage
export const STAT_INFO = {
  atk: { name: 'Attaque', fmt: (v) => `+${Math.round(v)}` },
  hp: { name: 'Vie', fmt: (v) => `+${Math.round(v)}` },
  armor: { name: 'Armure', fmt: (v) => `+${Math.round(v)}` },
  crit: { name: 'Critique', fmt: (v) => `+${Math.round(v * 100)} %` },
  critDmg: { name: 'Dégâts critiques', fmt: (v) => `+${Math.round(v * 100)} %` },
  lifesteal: { name: 'Vol de vie', fmt: (v) => `+${(v * 100).toFixed(1)} %` },
  cdr: { name: 'Recharge des sorts', fmt: (v) => `-${Math.round(v * 100)} %` },
  speed: { name: 'Vitesse', fmt: (v) => `+${Math.round(v * 100)} %` },
  spell: { name: 'Puissance des sorts', fmt: (v) => `+${Math.round(v * 100)} %` },
  mf: { name: 'Chance de butin', fmt: (v) => `+${Math.round(v * 100)} %` },
  dmgPct: { name: 'Dégâts', fmt: (v) => `+${Math.round(v * 100)} %` },
};
// Bonus aléatoires possibles sur un objet ; [min, max] à multiplier par la rareté (et le niveau pour hp/armor)
export const AFFIXES = {
  hp: [3, 6], armor: [0.8, 1.6], crit: [0.02, 0.05], critDmg: [0.08, 0.2], lifesteal: [0.01, 0.025],
  cdr: [0.03, 0.06], speed: [0.03, 0.06], spell: [0.06, 0.14], mf: [0.06, 0.14], dmgPct: [0.04, 0.09],
};

// ---------------------------------------------------------------- Emplacements d'équipement
export const SLOTS = {
  arme: { name: 'Arme', icon: '⚔️' },
  casque: { name: 'Casque', icon: '⛑️' },
  plastron: { name: 'Plastron', icon: '🛡️' },
  gants: { name: 'Gants', icon: '🧤' },
  bottes: { name: 'Bottes', icon: '🥾' },
  anneau: { name: 'Anneau', icon: '💍' },
  amulette: { name: 'Amulette', icon: '📿' },
};
export const WEAPON_BASE = { guerrier: ['Hache', '🪓'], paladin: ['Épée', '🗡️'], voleur: ['Dagues', '🔪'], chasseur: ['Arbalète', '🏹'], mage: ['Bâton', '🪄'] };
export const BASE_NAMES = {
  casque: ['Casque', 'Heaume', 'Capuche'], plastron: ['Plastron', 'Cuirasse', 'Brigandine'], gants: ['Gantelets', 'Gants', 'Mitaines'],
  bottes: ['Bottes', 'Jambières', 'Grèves'], anneau: ['Anneau', 'Chevalière', 'Bague'], amulette: ['Amulette', 'Pendentif', 'Talisman'],
};
export const SUFFIXES = ['du Loup', 'de Braise', 'du Givre', 'des Brumes', 'de l\'Aube', 'du Colosse', 'des Prés d\'Or', 'de Brumeval', 'du Chasseur', 'de la Sylve'];
export const PREFIXES = ['runique', 'mythique', 'arcanique', 'céleste', 'sauvage', 'funeste', 'sublime', 'insigne']; // adjectifs invariables en genre
export const LEGEND_NAMES = ['Fléau des Titans', 'Cœur d\'Étoile', 'Larme du Dragon', 'Murmure Éternel', 'Chant des Colosses', 'Ombre de l\'Abîme', 'Couronne de Cendres', 'Souffle de l\'Hiver'];

// ---------------------------------------------------------------- Armes légendaires offertes au début
export const STARTER_LEGENDARY = {
  guerrier: { name: 'Brise-Monde, Hache de l\'Aube', lore: 'Forgée dans le cœur d\'un colosse abattu. Chaque coup fait trembler la terre.' },
  paladin: { name: 'Aurore Éternelle', lore: 'Lame bénie par les premiers gardiens de Brumeval. Elle ne s\'éteint jamais.' },
  voleur: { name: 'Crocs du Néant', lore: 'Deux dagues jumelles qui boivent la lumière… et la vie.' },
  chasseur: { name: 'Murmure du Vent Sauvage', lore: 'Ses carreaux sifflent comme la tempête et ne manquent jamais leur cible.' },
  mage: { name: 'Bâton de l\'Astre Ardent', lore: 'Un fragment d\'étoile tombée palpite au sommet du bâton.' },
};
export const STARTER_STATS = { atk: 60, crit: 0.2, critDmg: 0.6, lifesteal: 0.08, cdr: 0.15, spell: 0.35, speed: 0.1, mf: 0.25 };

// ---------------------------------------------------------------- Matériaux
export const MATERIALS = {
  bois: { name: 'Bois robuste', icon: '🪵' },
  fer: { name: 'Minerai de fer', icon: '⛏️' },
  herbe: { name: 'Herbe médicinale', icon: '🌿' },
  cristal: { name: 'Cristal de givre', icon: '❄️' },
  obsidienne: { name: 'Obsidienne', icon: '🌑' },
  cuir: { name: 'Cuir épais', icon: '🟫' },
  croc: { name: 'Croc de givre', icon: '🦷' },
  ecaille: { name: 'Écaille de drake', icon: '🐉' },
  bave: { name: 'Mucus toxique', icon: '🧪' },
  eclat: { name: 'Éclat arcanique', icon: '✨' },
  essence: { name: 'Essence de colosse', icon: '🔥' },
};
// Points de récolte : où ils apparaissent, ce qu'ils donnent, à quoi ils ressemblent
export const NODES = {
  fer: { name: 'Filon de fer', verb: 'Miner', zones: { plains: 14, forest: 12, volcanic: 12 }, give: { fer: [1, 3] }, color: 0xc9b38a, look: 'ore' },
  bois: { name: 'Tas de bûches', verb: 'Couper', zones: { plains: 12, forest: 14, marsh: 10 }, give: { bois: [2, 3] }, color: 0x8a5a30, look: 'wood' },
  herbe: { name: 'Herbes médicinales', verb: 'Cueillir', zones: { plains: 14, marsh: 16 }, give: { herbe: [1, 3] }, color: 0x7aff6a, look: 'herb' },
  cristal: { name: 'Cristaux de givre', verb: 'Extraire', zones: { forest: 16 }, give: { cristal: [1, 2] }, color: 0x7ad8ff, look: 'crystal' },
  obsidienne: { name: 'Veine d\'obsidienne', verb: 'Extraire', zones: { volcanic: 18 }, give: { obsidienne: [1, 2], fer: [0, 1] }, color: 0xff5a1a, look: 'ore' },
};
// Butin de matériaux par monstre : [matériau, chance, min, max]
export const MONSTER_MATS = {
  sanglier: [['cuir', 0.75, 1, 2]],
  loup: [['cuir', 0.5, 1, 2], ['croc', 0.55, 1, 1]],
  crapaud: [['bave', 0.7, 1, 2], ['herbe', 0.3, 1, 1]],
  salamandre: [['ecaille', 0.65, 1, 2], ['obsidienne', 0.25, 1, 1]],
  ronceroc: [['essence', 1, 1, 2], ['cuir', 1, 3, 5], ['cristal', 1, 2, 4]],
  pyrocorne: [['essence', 1, 2, 3], ['ecaille', 1, 3, 5], ['obsidienne', 1, 3, 5]],
};

// ---------------------------------------------------------------- Forge
// cost : matériaux ; gold : prix en or. Les catalyseurs améliorent la rareté.
export const RECIPES = [
  { id: 'arme', slot: 'arme', cost: { fer: 6, bois: 3, cuir: 2 }, gold: 20 },
  { id: 'casque', slot: 'casque', cost: { fer: 5, cuir: 2 }, gold: 12 },
  { id: 'plastron', slot: 'plastron', cost: { fer: 8, cuir: 4 }, gold: 20 },
  { id: 'gants', slot: 'gants', cost: { cuir: 3, fer: 2 }, gold: 10 },
  { id: 'bottes', slot: 'bottes', cost: { cuir: 4, bois: 2 }, gold: 10 },
  { id: 'anneau', slot: 'anneau', cost: { cristal: 3, obsidienne: 2 }, gold: 25 },
  { id: 'amulette', slot: 'amulette', cost: { cristal: 2, ecaille: 2, croc: 1 }, gold: 25 },
  { id: 'potion', potion: 2, cost: { herbe: 3, bave: 1 }, gold: 0, name: '2 potions de soin', icon: '🧪' },
];
export const CATALYSTS = {
  aucun: { name: 'Sans catalyseur', cost: {}, odds: [55, 32, 11, 2] },
  eclat: { name: '5 Éclats arcaniques', cost: { eclat: 5 }, odds: [15, 50, 28, 7] },
  essence: { name: '1 Essence de colosse', cost: { essence: 1 }, odds: [0, 0, 65, 35] },
};
export const DROP_ODDS = { normal: [62, 27, 9, 2], boss: [0, 20, 55, 25] };

// ---------------------------------------------------------------- Sorts : 5 par classe
// fx : type d'effet (voir castSpell dans main.js). cd : recharge (s). mult : multiplicateur de dégâts.
export const SPELLS = {
  guerrier: [
    { id: 'tourbillon', name: 'Tourbillon', icon: '🌀', cd: 7, fx: 'nova', mult: 2.4, radius: 6.5, color: 0xffffff, spin: true, desc: 'Tournoie et frappe tout autour de lui.' },
    { id: 'bond', name: 'Bond fracassant', icon: '🦘', cd: 9, fx: 'target', leap: true, mult: 2.2, radius: 4.5, stun: 1.2, range: 16, color: 0xffb35a, desc: 'Bondit sur l\'ennemi et assomme tout autour de l\'impact.' },
    { id: 'cri', name: 'Cri de guerre', icon: '📯', cd: 18, fx: 'buff', buff: { dmgPct: 0.4, armor: 40 }, dur: 8, color: 0xff4a2a, desc: '+40 % de dégâts et +40 armure pendant 8 s.' },
    { id: 'charge', name: 'Charge brutale', icon: '🐂', cd: 8, fx: 'dash', dist: 13, mult: 1.8, width: 2.6, stun: 0.8, color: 0xffd27a, desc: 'Fonce droit devant et renverse tout sur son passage.' },
    { id: 'seisme', name: 'Séisme', icon: '🌋', cd: 22, fx: 'nova', mult: 3.6, radius: 10, stun: 2, color: 0xff8a3a, shake: 0.6, ult: true, desc: 'Frappe le sol : énorme onde de choc qui assomme.' },
  ],
  paladin: [
    { id: 'lumiere', name: 'Lumière sacrée', icon: '✨', cd: 10, fx: 'nova', mult: 1.8, radius: 7, heal: 0.35, pillar: 0xfff0a0, color: 0xffe066, desc: 'Explosion de lumière : soigne 35 % et blesse autour.' },
    { id: 'jugement', name: 'Marteau du jugement', icon: '🔨', cd: 8, fx: 'target', mult: 2.6, radius: 3.5, stun: 1.5, range: 20, delay: 0.35, color: 0xffe9a0, desc: 'Un marteau céleste écrase la cible et l\'assomme.' },
    { id: 'bouclier', name: 'Bouclier divin', icon: '🛡️', cd: 20, fx: 'buff', buff: { armor: 160, regen: 0.04 }, dur: 6, color: 0xffe066, desc: 'Réduit fortement les dégâts et soigne 4 % par seconde pendant 6 s.' },
    { id: 'consecration', name: 'Consécration', icon: '☀️', cd: 12, fx: 'pulses', mult: 1.0, radius: 6.5, count: 4, every: 0.7, color: 0xffd04a, desc: 'Sanctifie le sol : 4 vagues de lumière autour de vous.' },
    { id: 'colere', name: 'Colère céleste', icon: '⚡', cd: 24, fx: 'multi', mult: 3.0, radius: 3, count: 6, range: 16, stun: 1, pillar: 0xfff6c0, color: 0xfff0a0, ult: true, desc: 'Des colonnes de lumière frappent jusqu\'à 6 ennemis.' },
  ],
  voleur: [
    { id: 'ombre', name: 'Pas de l\'ombre', icon: '🌑', cd: 6, fx: 'shadow', mult: 3.5, invuln: true, desc: 'Se téléporte dans le dos de l\'ennemi et le poignarde.' },
    { id: 'eventail', name: 'Éventail de lames', icon: '🔪', cd: 6, fx: 'volley', proj: 'dagger', count: 7, spread: 1.2, mult: 0.9, desc: 'Lance 7 dagues en éventail.' },
    { id: 'poison', name: 'Lames empoisonnées', icon: '☠️', cd: 16, fx: 'buff', buff: { dmgPct: 0.6, crit: 0.25 }, dur: 7, color: 0x6aff4a, desc: '+60 % de dégâts et +25 % de critique pendant 7 s.' },
    { id: 'fumigene', name: 'Bombe fumigène', icon: '💨', cd: 14, fx: 'nova', mult: 0.6, radius: 6, stun: 2.2, color: 0x9a8aaa, invuln: true, desc: 'Nuage aveuglant : étourdit tous les ennemis proches.' },
    { id: 'danse', name: 'Danse des lames', icon: '🗡️', cd: 22, fx: 'dance', mult: 2.4, count: 6, range: 18, invuln: true, ult: true, desc: 'Frappe tour à tour jusqu\'à 6 ennemis en se téléportant.' },
  ],
  chasseur: [
    { id: 'pluie', name: 'Pluie de flèches', icon: '🎯', cd: 8, fx: 'rain', mult: 2.3, radius: 6, range: 24, color: 0x9aff7a, desc: 'Une volée de flèches s\'abat sur la zone ciblée.' },
    { id: 'multiple', name: 'Tir multiple', icon: '🏹', cd: 5, fx: 'volley', proj: 'arrow', count: 5, spread: 0.7, mult: 1.1, desc: 'Tire 5 carreaux en éventail.' },
    { id: 'perforant', name: 'Carreau perforant', icon: '➶', cd: 9, fx: 'pierce', mult: 3.2, length: 28, width: 2.2, color: 0xaaffdd, desc: 'Un tir qui traverse tous les ennemis alignés.' },
    { id: 'piege', name: 'Piège de givre', icon: '🧊', cd: 12, fx: 'nova', mult: 1.2, radius: 6, slow: 5, stun: 1.2, color: 0x9ad8ff, desc: 'Gèle les ennemis proches et les ralentit.' },
    { id: 'faucon', name: 'Œil du faucon', icon: '🦅', cd: 25, fx: 'buff', buff: { dmgPct: 0.5, crit: 0.3, speed: 0.2 }, dur: 10, color: 0x9aff7a, ult: true, desc: '+50 % de dégâts, +30 % de critique, +20 % de vitesse pendant 10 s.' },
  ],
  mage: [
    { id: 'nova', name: 'Nova de givre', icon: '❄️', cd: 9, fx: 'nova', mult: 2.0, radius: 8, slow: 4, color: 0x9ad8ff, desc: 'Gèle les ennemis autour de lui et les ralentit.' },
    { id: 'meteore', name: 'Météore', icon: '☄️', cd: 11, fx: 'target', mult: 4.0, radius: 5, range: 24, delay: 0.8, meteor: true, color: 0xff6a1a, desc: 'Fait tomber un météore sur la cible.' },
    { id: 'eclairs', name: 'Chaîne d\'éclairs', icon: '⚡', cd: 7, fx: 'chain', mult: 1.9, count: 5, range: 22, color: 0x9ab8ff, desc: 'Un éclair rebondit sur 5 ennemis.' },
    { id: 'blink', name: 'Téléportation', icon: '🌀', cd: 6, fx: 'blink', dist: 12, invuln: true, color: 0xb86aff, desc: 'Se téléporte 12 m devant soi.' },
    { id: 'tempete', name: 'Tempête de feu', icon: '🔥', cd: 25, fx: 'target', mult: 2.6, radius: 4.5, range: 24, delay: 0.6, meteor: true, count: 6, scatter: 7, color: 0xff4a10, ult: true, desc: 'Six météores pleuvent autour de la cible.' },
  ],
};

// ---------------------------------------------------------------- Talents
// 3 branches × 5 paliers. Le palier n demande 3 × n points dans la branche.
export const TALENT_TREES = [
  {
    id: 'ferocite', name: 'Férocité', icon: '⚔️', color: '#ff7a5a',
    talents: [
      { id: 'force', name: 'Force brute', icon: '💪', max: 5, per: { dmgPct: 0.06 }, desc: '+6 % de dégâts par rang.' },
      { id: 'precision', name: 'Précision', icon: '🎯', max: 5, per: { crit: 0.03 }, desc: '+3 % de chance de critique par rang.' },
      { id: 'devastation', name: 'Coups dévastateurs', icon: '💥', max: 3, per: { critDmg: 0.2 }, desc: '+20 % de dégâts critiques par rang.' },
      { id: 'soif', name: 'Soif de sang', icon: '🩸', max: 3, per: { lifesteal: 0.03 }, desc: '+3 % de vol de vie par rang.' },
      { id: 'execution', name: 'Exécution', icon: '☠️', max: 1, per: { execute: 0.6 }, desc: '+60 % de dégâts contre les ennemis sous 30 % de vie.' },
    ],
  },
  {
    id: 'tenacite', name: 'Ténacité', icon: '🛡️', color: '#7ac0ff',
    talents: [
      { id: 'vigueur', name: 'Vigueur', icon: '❤️', max: 5, per: { hpPct: 0.08 }, desc: '+8 % de vie maximale par rang.' },
      { id: 'fer', name: 'Peau de fer', icon: '🪨', max: 5, per: { armor: 10 }, desc: '+10 armure par rang.' },
      { id: 'regen', name: 'Régénération', icon: '🌱', max: 3, per: { regen: 0.006 }, desc: 'Régénère 0,6 % de vie par seconde par rang.' },
      { id: 'agilite', name: 'Agilité', icon: '🍃', max: 3, per: { speed: 0.05, dodgeCost: 0.15 }, desc: '+5 % de vitesse et esquive 15 % moins coûteuse par rang.' },
      { id: 'survie', name: 'Seconde vie', icon: '👼', max: 1, per: { cheatDeath: 1 }, desc: 'Une fois par minute, survit à un coup mortel avec 30 % de vie.' },
    ],
  },
  {
    id: 'arcanes', name: 'Arcanes', icon: '✨', color: '#c08aff',
    talents: [
      { id: 'puissance', name: 'Puissance des sorts', icon: '🔮', max: 5, per: { spell: 0.08 }, desc: '+8 % de dégâts des sorts par rang.' },
      { id: 'celerite', name: 'Célérité', icon: '⏳', max: 5, per: { cdr: 0.05 }, desc: '-5 % de temps de recharge par rang.' },
      { id: 'fortune', name: 'Fortune', icon: '🍀', max: 3, per: { mf: 0.12 }, desc: '+12 % de chance de butin et de rareté par rang.' },
      { id: 'alchimie', name: 'Alchimie', icon: '⚗️', max: 3, per: { healPct: 0.15 }, desc: '+15 % aux soins (potions, sorts) par rang.' },
      { id: 'maitrise', name: 'Maîtrise arcanique', icon: '🌟', max: 1, per: { freeCast: 0.2 }, desc: '20 % de chance qu\'un sort ne déclenche pas sa recharge.' },
    ],
  },
];
