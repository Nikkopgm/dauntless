// Interface du jeu de rôle : roue des sorts, sac (équipement, objets, matériaux, forge, sorts)
// et arbre de talents. Les panneaux sont créés en JavaScript ; le style est dans style.css.
import { STAT_INFO } from './data.js';
import {
  RARITY, SLOTS, MATERIALS, RECIPES, CATALYSTS, TALENT_TREES, BAG_SIZE,
  equip, unequip, salvage, craft, canAfford, itemScore, talentState, learnTalent, talentPointsFree, resetTalents,
} from './systems.js';

const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function statLines(stats, cmp) {
  return Object.keys(STAT_INFO).filter((k) => stats[k]).map((k) => {
    let diff = '';
    if (cmp) {
      const d = (stats[k] || 0) - (cmp[k] || 0);
      if (Math.abs(d) > 1e-6) diff = ` <span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'}</span>`;
    }
    return `<div class="sl"><span>${STAT_INFO[k].name}</span><b>${STAT_INFO[k].fmt(stats[k])}</b>${diff}</div>`;
  }).join('');
}

// ctx : { player, cls(), spells(), stats(), changed(), toast(), setOpen(bool) }
export function createRpgUI(ctx) {
  const { player } = ctx;

  // ------------------------------------------------------------ Roue des sorts
  const actions = document.getElementById('actions');
  const spellBtns = [];
  const R = 150, place = (b, ang, r, size) => {
    const a = ang * Math.PI / 180;
    b.style.right = `${46 + Math.cos(a) * r - size / 2}px`;
    b.style.bottom = `${46 + Math.sin(a) * r - size / 2}px`;
  };
  for (let i = 0; i < 5; i++) {
    const b = el(`<button class="act round spell" data-i="${i}"><span class="si"></span><i class="cdw"></i><em class="cdt"></em><small class="sk">${i + 1}</small></button>`);
    place(b, i * 22.5, R, 58);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); ctx.cast(i); });
    actions.appendChild(b);
    spellBtns.push(b);
  }
  place(document.getElementById('bDodge'), 12, 88, 56);
  place(document.getElementById('bPotion'), 78, 88, 52);
  function refreshSpells() {
    ctx.spells().forEach((s, i) => { spellBtns[i].querySelector('.si').textContent = s.icon; spellBtns[i].title = s.name; spellBtns[i].classList.toggle('ult', !!s.ult); });
  }
  function updateSpells() {
    const sp = ctx.spells();
    for (let i = 0; i < 5; i++) {
      const cd = player.cds[i], max = player.cdMax?.[i] || sp[i].cd;
      const k = cd > 0 ? cd / max : 0;
      const b = spellBtns[i];
      b.querySelector('.cdw').style.background = k > 0 ? `conic-gradient(#000b ${k * 360}deg, transparent 0)` : 'none';
      b.querySelector('.cdt').textContent = cd > 0.05 ? (cd >= 10 ? Math.ceil(cd) : cd.toFixed(1)) : '';
      b.classList.toggle('ready', cd <= 0);
    }
  }

  // ------------------------------------------------------------ Sac
  const bag = el(`<div id="bag" class="panel wide hidden">
    <div class="ph"><h2>🎒 Sac</h2><div class="tabs"></div><button class="x">✕</button></div>
    <div class="pc"></div>
    <div id="itemPop" class="hidden"></div>
  </div>`);
  document.body.appendChild(bag);
  const TABS = [['equip', 'Équipement'], ['bag', 'Objets'], ['mats', 'Matériaux'], ['forge', 'Forge'], ['spells', 'Sorts']];
  let tab = 'equip', forgeCat = 'aucun';
  const tabsEl = bag.querySelector('.tabs'), body = bag.querySelector('.pc'), pop = bag.querySelector('#itemPop');
  tabsEl.innerHTML = TABS.map(([id, n]) => `<button class="tab" data-t="${id}">${n}</button>`).join('');
  tabsEl.addEventListener('click', (e) => { const t = e.target.closest('.tab'); if (t) { tab = t.dataset.t; render(); } });
  bag.querySelector('.x').onclick = () => closeBag();

  const itemCell = (it) => `<div class="cell r-${it.rarity}" data-uid="${it.uid}"><span>${it.icon}</span></div>`;
  function render() {
    for (const b of tabsEl.children) b.classList.toggle('on', b.dataset.t === tab);
    const S = ctx.stats();
    if (tab === 'equip') {
      const slots = Object.entries(SLOTS).map(([k, s]) => {
        const it = player.equip[k];
        return `<div class="eq ${it ? 'r-' + it.rarity : 'empty'}" data-slot="${k}"><span class="ei">${it ? it.icon : s.icon}</span>
          <div><small>${s.name}</small><b style="color:${it ? RARITY[it.rarity].color : '#8a7a5a'}">${it ? esc(it.name) : 'Vide'}</b></div></div>`;
      }).join('');
      const keys = ['atk', 'hp', 'armor', 'crit', 'critDmg', 'lifesteal', 'cdr', 'speed', 'spell', 'mf', 'dmgPct'];
      const st = keys.map((k) => {
        let v = S[k] || 0, txt;
        if (k === 'atk') txt = Math.round(ctx.attackValue());
        else if (k === 'hp') txt = S.hp;
        else if (k === 'armor') txt = `${Math.round(S.armor)} (−${Math.round(S.reduction * 100)} % dégâts)`;
        else txt = STAT_INFO[k].fmt(v);
        return `<div class="sl"><span>${STAT_INFO[k].name}</span><b>${txt}</b></div>`;
      }).join('');
      body.innerHTML = `<div class="cols"><div class="eqlist">${slots}</div><div class="stbox"><h3>Statistiques</h3>${st}</div></div>`;
    } else if (tab === 'bag') {
      const cells = player.bag.map(itemCell).join('') + '<div class="cell empty"></div>'.repeat(Math.max(0, BAG_SIZE - player.bag.length));
      body.innerHTML = `<div class="bagbar"><span>${player.bag.length}/${BAG_SIZE} objets · ${player.gold} 🪙</span>
        <button class="ghost small2" data-act="salvageAll">♻️ Recycler les objets neutres</button></div><div class="grid">${cells}</div>`;
    } else if (tab === 'mats') {
      const rows = Object.entries(MATERIALS).map(([k, m]) => `<div class="mat ${player.mats[k] ? '' : 'zero'}"><span>${m.icon}</span><b>${m.name}</b><em>${player.mats[k] || 0}</em></div>`).join('');
      const quest = Object.entries(player.inv || {}).filter(([, n]) => n > 0).map(([k, n]) => `<div class="mat"><span>📦</span><b>${esc(ctx.questItemName(k))}</b><em>${n}</em></div>`).join('');
      body.innerHTML = `<p class="hint">Récoltez les ressources brillantes dans la nature (bouton d'action) et dépouillez les monstres. Recyclez les objets pour obtenir des ✨.</p>
        <div class="mats">${rows}</div>${quest ? `<h3>Objets de quête</h3><div class="mats">${quest}</div>` : ''}`;
    } else if (tab === 'forge') {
      const cats = Object.entries(CATALYSTS).map(([k, c]) => {
        const odds = c.odds.map((o, i) => `<i style="color:${RARITY[['neutre', 'rare', 'epique', 'legendaire'][i]].color}">${o}%</i>`).join(' ');
        return `<label class="cat ${forgeCat === k ? 'on' : ''}" data-cat="${k}"><b>${c.name}</b><small>${odds}</small></label>`;
      }).join('');
      const rows = RECIPES.map((r) => {
        const cost = { ...r.cost };
        if (!r.potion) for (const k in CATALYSTS[forgeCat].cost) cost[k] = (cost[k] || 0) + CATALYSTS[forgeCat].cost[k];
        const costs = Object.entries(cost).map(([k, n]) => `<span class="${(player.mats[k] || 0) >= n ? 'ok' : 'no'}">${MATERIALS[k].icon}${player.mats[k] || 0}/${n}</span>`).join(' ')
          + (r.gold ? ` <span class="${player.gold >= r.gold ? 'ok' : 'no'}">🪙${r.gold}</span>` : '');
        const name = r.potion ? r.name : SLOTS[r.slot].name, icon = r.potion ? r.icon : SLOTS[r.slot].icon;
        return `<div class="rec"><span class="ri">${icon}</span><div><b>${name}</b><small>${costs}</small></div>
          <button class="small2" data-craft="${r.id}" ${canAfford(player, cost, r.gold) ? '' : 'disabled'}>Forger</button></div>`;
      }).join('');
      body.innerHTML = `<p class="hint">Catalyseur (augmente la rareté) :</p><div class="cats">${cats}</div><div class="recs">${rows}</div>`;
    } else if (tab === 'spells') {
      body.innerHTML = ctx.spells().map((s, i) => `<div class="rec"><span class="ri">${s.icon}</span><div><b>${i + 1}. ${s.name}${s.ult ? ' <em class="ultb">Ultime</em>' : ''}</b>
        <small>${s.desc} · recharge ${Math.round(s.cd * (1 - S.cdr) * 10) / 10} s</small></div></div>`).join('')
        + '<p class="hint">Les dégâts des sorts augmentent avec votre attaque et la puissance des sorts.</p>';
    }
  }
  function showItem(it, fromSlot) {
    const cur = player.equip[it.slot];
    const cmp = !fromSlot && cur ? cur.stats : null;
    const delta = !fromSlot && cur ? itemScore(it) - itemScore(cur) : 0;
    pop.innerHTML = `<div class="ip r-${it.rarity}">
      <div class="ih"><span class="ii">${it.icon}</span><div><b style="color:${RARITY[it.rarity].color}">${esc(it.name)}</b>
      <small>${RARITY[it.rarity].name} · ${SLOTS[it.slot].name} · niveau ${it.ilvl}</small></div></div>
      ${statLines(it.stats, cmp)}
      ${it.lore ? `<p class="lore">« ${esc(it.lore)} »</p>` : ''}
      ${!fromSlot && cur ? `<p class="hint">Comparé à : <b style="color:${RARITY[cur.rarity].color}">${esc(cur.name)}</b> — ${delta >= 0 ? '<span class="up">meilleur</span>' : '<span class="down">moins bon</span>'}</p>` : ''}
      <div class="row">${fromSlot ? '<button data-act="unequip">Retirer</button>'
        : `<button data-act="equip">Équiper</button><button class="ghost" data-act="sell">Vendre ${RARITY[it.rarity].sell} 🪙</button><button class="ghost" data-act="salvage">Recycler +${RARITY[it.rarity].salvage} ✨</button>`}
      <button class="ghost" data-act="closePop">Fermer</button></div></div>`;
    pop.dataset.uid = it.uid; pop.dataset.slot = fromSlot ? it.slot : '';
    pop.classList.remove('hidden');
  }
  bag.addEventListener('click', (e) => {
    const t = e.target;
    const cell = t.closest('.cell[data-uid]');
    if (cell) { showItem(player.bag.find((x) => x.uid === +cell.dataset.uid)); return; }
    const eq = t.closest('.eq[data-slot]');
    if (eq && player.equip[eq.dataset.slot]) { showItem(player.equip[eq.dataset.slot], true); return; }
    const cat = t.closest('.cat');
    if (cat) { forgeCat = cat.dataset.cat; render(); return; }
    const cr = t.closest('[data-craft]');
    if (cr) {
      const res = craft(player, cr.dataset.craft, forgeCat, player.cls);
      if (res.error) ctx.toast(res.error);
      else if (res.potion) ctx.toast(`🧪 +${res.potion} potions`);
      else { ctx.toast(`⚒ Forgé : <b style="color:${RARITY[res.item.rarity].color}">${esc(res.item.name)}</b> (${RARITY[res.item.rarity].name})`); tab = 'bag'; }
      ctx.changed(); render();
      if (res.item) showItem(res.item);
      return;
    }
    const act = t.closest('[data-act]')?.dataset.act;
    if (!act) return;
    const uid = +pop.dataset.uid;
    if (act === 'closePop') pop.classList.add('hidden');
    if (act === 'equip') { equip(player, uid); pop.classList.add('hidden'); ctx.changed(); }
    if (act === 'unequip') { if (!unequip(player, pop.dataset.slot)) ctx.toast('Sac plein'); pop.classList.add('hidden'); ctx.changed(); }
    if (act === 'salvage') { const n = salvage(player, uid); ctx.toast(`♻️ +${n} ✨`); pop.classList.add('hidden'); ctx.changed(); }
    if (act === 'sell') {
      const i = player.bag.findIndex((x) => x.uid === uid);
      if (i >= 0) { const g = RARITY[player.bag[i].rarity].sell; player.gold += g; player.bag.splice(i, 1); ctx.toast(`+${g} 🪙`); }
      pop.classList.add('hidden'); ctx.changed();
    }
    if (act === 'salvageAll') {
      let n = 0;
      for (const it of player.bag.filter((x) => x.rarity === 'neutre')) n += salvage(player, it.uid);
      ctx.toast(n ? `♻️ +${n} ✨` : 'Aucun objet neutre'); ctx.changed();
    }
    render();
  });
  function openBag(t) { if (t) tab = t; pop.classList.add('hidden'); render(); bag.classList.remove('hidden'); ctx.setOpen(true); }
  function closeBag() { bag.classList.add('hidden'); ctx.setOpen(false); }

  // ------------------------------------------------------------ Talents
  const tal = el(`<div id="talents" class="panel wide hidden">
    <div class="ph"><h2>🌟 Talents</h2><span class="pts"></span><button class="x">✕</button></div>
    <div class="trees"></div>
    <div class="tdesc"></div>
  </div>`);
  document.body.appendChild(tal);
  let selT = null;
  tal.querySelector('.x').onclick = () => closeTalents();
  function renderTalents() {
    tal.querySelector('.pts').innerHTML = `Points disponibles : <b>${talentPointsFree(player)}</b> <button class="ghost small2" data-reset>Réinitialiser (${resetCost()} 🪙)</button>`;
    tal.querySelector('.trees').innerHTML = TALENT_TREES.map((tr) => `<div class="tree"><h3 style="color:${tr.color}">${tr.icon} ${tr.name}</h3>
      ${tr.talents.map((t, i) => {
        const st = talentState(player, tr.id, i);
        const cls = st.locked ? 'locked' : st.maxed ? 'maxed' : st.can ? 'can' : '';
        return `<div class="tn ${cls} ${selT && selT[0] === tr.id && selT[1] === i ? 'sel' : ''}" data-tr="${tr.id}" data-i="${i}" style="--c:${tr.color}">
          <span>${st.locked ? '🔒' : t.icon}</span><div><b>${t.name}</b><small>${st.rank}/${t.max}${st.locked ? ` · ${st.need} pts requis` : ''}</small></div></div>`;
      }).join('')}</div>`).join('');
    const d = tal.querySelector('.tdesc');
    if (selT) {
      const st = talentState(player, selT[0], selT[1]);
      d.innerHTML = `<b>${st.t.icon} ${st.t.name}</b> (${st.rank}/${st.t.max}) — ${st.t.desc}
        <button data-learn ${st.can ? '' : 'disabled'}>${st.maxed ? 'Maximum' : st.locked ? `Verrouillé (${st.need} pts dans la branche)` : 'Apprendre +1'}</button>`;
    } else d.innerHTML = '<span class="hint">Touchez un talent pour voir son effet. Vous gagnez 1 point par niveau.</span>';
  }
  const resetCost = () => 20 * player.level;
  tal.addEventListener('click', (e) => {
    const n = e.target.closest('.tn');
    if (n) { selT = [n.dataset.tr, +n.dataset.i]; renderTalents(); return; }
    if (e.target.closest('[data-learn]') && selT) { if (learnTalent(player, selT[0], selT[1])) ctx.changed(); renderTalents(); updateBadges(); }
    if (e.target.closest('[data-reset]')) {
      if (player.gold < resetCost()) { ctx.toast('Pas assez d\'or'); return; }
      player.gold -= resetCost(); resetTalents(player); ctx.changed(); renderTalents(); updateBadges();
    }
  });
  function openTalents() { renderTalents(); tal.classList.remove('hidden'); ctx.setOpen(true); }
  function closeTalents() { tal.classList.add('hidden'); ctx.setOpen(false); }

  function updateBadges() {
    const b = document.getElementById('talBadge'), n = talentPointsFree(player);
    if (b) { b.textContent = n; b.classList.toggle('hidden', n <= 0); }
  }
  return {
    refreshSpells, updateSpells, openBag, closeBag, openTalents, closeTalents, updateBadges,
    isOpen: () => !bag.classList.contains('hidden') || !tal.classList.contains('hidden'),
    closeAll() { closeBag(); closeTalents(); },
  };
}
