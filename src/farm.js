// Farm rules: unlocking lands, planting, daily chores, growth, harvests, deaths and sabotage spells.
// A farm has six lands ("slots", see SLOTS in state.js). Money is called bread.
import { getPack, getItemDef, farmPacks } from './packs.js';
import { state, today, save, SLOTS, CORE_PACKS, currentSeason } from './state.js';

/** How many things fit on one land, by layout. */
export const LAYOUT_CELLS = { plots: 18, pond: 6, pasture: 6, cave: 6, shop: 6, lab: 6 };

export const SPELLS = {
  weeds: { name: 'Weed Whirl', icon: '🌿', target: 'other', desc: 'Covers one of their things in weeds. It stops growing until they pull them.' },
  drowsy: { name: 'Drowsy Dust', icon: '💤', target: 'other', desc: 'Sets one of their things back by a day of growth.' },
  thirst: { name: 'Thirsty Hex', icon: '🌵', target: 'other', desc: "Undoes today's chores on one of their things." },
  charm: { name: 'Lucky Charm', icon: '🍀', target: 'self', desc: 'Protects your own farm from the next spell someone casts on it.' },
};
const SPELL_POOL = ['weeds', 'weeds', 'drowsy', 'drowsy', 'thirst', 'thirst', 'charm'];

const uid = () => Math.random().toString(36).slice(2, 9);

/** A land you can work on: unlocked and holding a pack that is installed. */
export const usable = (slot) => !!(slot && slot.unlocked && slot.packId && getPack(slot.packId));
export const capacity = (slot) => (usable(slot) ? LAYOUT_CELLS[getPack(slot.packId).layout] || 6 : 0);

/** Packs that can go on a wildcard land: every farm pack except the four core ones. */
export const wildcardPacks = () => farmPacks().filter((p) => !CORE_PACKS.includes(p.id));

/** Seasons: an item with a "seasons" list can only be planted during one of them. */
export const inSeason = (def, season = currentSeason()) => !def.seasons || !def.seasons.length || def.seasons.includes(season);

function lastDoneFor(slot, item, choreId, def) {
  const v = def.scope === 'zone' ? slot.lastDone[choreId] : item.lastDone[choreId];
  return v === undefined ? item.bornDay : v;
}

/** Every chore on an item with whether it's due today. Weeds show up as an extra chore. */
export function choresFor(slot, item, day = today()) {
  const pack = getPack(slot.packId);
  const def = getItemDef(slot.packId, item.itemId);
  if (!pack || !def) return [];
  const list = def.chores.map((cid) => {
    const c = pack.chores[cid];
    const last = lastDoneFor(slot, item, cid, c);
    return { id: cid, def: c, last, due: day - last >= c.every, danger: day - last >= c.dieAfter - 1 };
  });
  if (item.weeds) list.unshift({ id: '_weeds', def: { label: 'Pull weeds', scope: 'item' }, due: true, danger: false });
  return list;
}

/** How many chores are due on one land. */
export function dueCount(slot) {
  if (!usable(slot)) return 0;
  return slot.items.filter((i) => !i.dead).reduce((n, i) => n + choresFor(slot, i).filter((c) => c.due).length, 0);
}

export function target(item, def) {
  if (def.harvest.mode === 'repeat') return def.growDays + (item.harvests || 0) * def.harvest.every;
  return def.growDays;
}
export const isReady = (item, def) => !item.dead && item.progress >= target(item, def);

/** Bring a farm up to date: kill neglected things, credit days where every chore was done. */
export function settle(player, day = today()) {
  for (const slot of player.farm.slots) {
    if (!usable(slot)) continue;
    const pack = getPack(slot.packId);
    for (const item of slot.items) {
      const def = getItemDef(slot.packId, item.itemId);
      if (!def || item.dead) continue;
      if (player.demo) { // demo teammates are diligent
        def.chores.forEach((c) => { if (pack.chores[c].scope === 'zone') slot.lastDone[c] = day; else item.lastDone[c] = day; });
        item.weeds = false;
      }
      const chores = choresFor(slot, item, day);
      if (chores.some((c) => c.id !== '_weeds' && day - c.last >= c.def.dieAfter)) {
        item.dead = true;
        player.farm.log.unshift({ ts: Date.now(), text: `Your ${def.name.toLowerCase()} ${pack.lossText || 'died'}.` });
        continue;
      }
      if (!item.weeds && item.credited !== day && chores.every((c) => !c.due) && !isReady(item, def)) {
        item.progress += 1;
        item.credited = day;
      }
    }
  }
  player.farm.log = player.farm.log.slice(0, 30);
}

/** Unlock a land with bread. Wildcard lands then need a pack chosen with chooseWildcard. */
export function unlockSlot(player, slotIdx) {
  const def = SLOTS[slotIdx], slot = player.farm.slots[slotIdx];
  if (slot.unlocked) throw new Error('That land is already yours.');
  if (player.bread < def.cost) throw new Error(`You need ${def.cost} bread to unlock it.`);
  player.bread -= def.cost;
  slot.unlocked = true;
  slot.packId = def.packId;
  save('farm');
}

export function chooseWildcard(player, slotIdx, packId) {
  const slot = player.farm.slots[slotIdx];
  if (SLOTS[slotIdx].packId) throw new Error('Only wildcard lands can change pack.');
  if (slot.items.length) throw new Error('Clear this land before switching packs.');
  if (!wildcardPacks().some((p) => p.id === packId)) throw new Error("That pack can't go here.");
  slot.packId = packId;
  slot.lastDone = {};
  save('farm');
}

/** Empty a wildcard land so another pack can go there. */
export function clearWildcard(player, slotIdx) {
  const slot = player.farm.slots[slotIdx];
  if (SLOTS[slotIdx].packId) return;
  slot.packId = null; slot.items = []; slot.lastDone = {};
  save('farm');
}

export function firstFreeCell(slot) {
  for (let c = 0; c < capacity(slot); c++) if (!slot.items.some((i) => i.cell === c)) return c;
  return -1;
}

export function plant(player, slotIdx, itemId, cell = null) {
  const slot = player.farm.slots[slotIdx];
  const def = getItemDef(slot.packId, itemId);
  if (!def) throw new Error('Unknown item');
  if (!inSeason(def)) throw new Error(`${def.name} can't be planted in ${currentSeason()}.`);
  if (player.bread < def.cost) throw new Error(`You need ${def.cost} bread for that.`);
  const c = cell === null || cell === undefined ? firstFreeCell(slot) : cell;
  if (c < 0) throw new Error('This land is full. Harvest something first.');
  if (slot.items.some((i) => i.cell === c)) throw new Error('That spot is taken.');
  player.bread -= def.cost;
  const day = today();
  slot.items.push({ uid: uid(), itemId, cell: c, bornDay: day, progress: 0, credited: null, harvests: 0, lastDone: {}, dead: false, weeds: false });
  settle(player, day);
  save('farm');
}

/** Do one chore. Returns the spell id if the chore dropped one. */
export function doChore(player, slotIdx, itemUid, choreId) {
  const slot = player.farm.slots[slotIdx];
  const pack = getPack(slot.packId);
  const item = slot.items.find((i) => i.uid === itemUid);
  const day = today();
  if (choreId === '_weeds') { item.weeds = false; }
  else {
    const c = pack.chores[choreId];
    if (c.scope === 'zone') slot.lastDone[choreId] = day; else item.lastDone[choreId] = day;
  }
  let spell = null;
  if (Math.random() < (pack.spellChance ?? 0.15)) {
    spell = SPELL_POOL[Math.floor(Math.random() * SPELL_POOL.length)];
    player.spells[spell] = (player.spells[spell] || 0) + 1;
  }
  settle(player, day);
  save('farm');
  return spell;
}

/** Do every due chore, on one land (slotIdx) or the whole farm (null). */
export function doAllChores(player, onlySlot = null) {
  let n = 0; const spells = [];
  player.farm.slots.forEach((slot, si) => {
    if (!usable(slot) || (onlySlot !== null && si !== onlySlot)) return;
    slot.items.forEach((item) => {
      if (item.dead) return;
      choresFor(slot, item).filter((c) => c.due).forEach((c) => {
        if (c.id !== '_weeds' && getPack(slot.packId).chores[c.id].scope === 'zone' && slot.lastDone[c.id] === today()) return;
        const s = doChore(player, si, item.uid, c.id); n++;
        if (s) spells.push(s);
      });
    });
  });
  return { n, spells };
}

export function harvest(player, slotIdx, itemUid) {
  const slot = player.farm.slots[slotIdx];
  const item = slot.items.find((i) => i.uid === itemUid);
  const def = getItemDef(slot.packId, item.itemId);
  if (!isReady(item, def)) throw new Error('Not ready yet.');
  player.bread += def.harvest.sell;
  if (def.harvest.mode === 'once') slot.items = slot.items.filter((i) => i !== item);
  else item.harvests = (item.harvests || 0) + 1;
  save('farm');
  return def.harvest.sell;
}

export function removeItem(player, slotIdx, itemUid) {
  const slot = player.farm.slots[slotIdx];
  slot.items = slot.items.filter((i) => i.uid !== itemUid);
  save('farm');
}

/** Cast a spell. Results are anonymous: the victim only sees "someone". */
export function castSpell(caster, victim, spellId, slotIdx, itemUid) {
  if (!caster.spells[spellId]) throw new Error("You don't have that spell.");
  caster.spells[spellId] -= 1;
  const sp = SPELLS[spellId];
  if (spellId === 'charm') {
    caster.farm.shield = (caster.farm.shield || 0) + 1;
    save('farm');
    return 'Your farm is protected from the next spell.';
  }
  if (victim.farm.shield > 0) {
    victim.farm.shield -= 1;
    victim.farm.log.unshift({ ts: Date.now(), text: `Your Lucky Charm blocked someone's ${sp.name}! 🍀` });
    save('farm');
    return `Bounced! ${victim.name} had a Lucky Charm.`;
  }
  const slot = victim.farm.slots[slotIdx];
  const item = slot.items.find((i) => i.uid === itemUid);
  const def = getItemDef(slot.packId, item.itemId);
  const pack = getPack(slot.packId);
  if (spellId === 'weeds') item.weeds = true;
  if (spellId === 'drowsy') item.progress = Math.max(0, item.progress - 1);
  if (spellId === 'thirst') {
    const day = today();
    def.chores.forEach((c) => { if (pack.chores[c].scope !== 'zone') item.lastDone[c] = day - pack.chores[c].every; });
    if (item.credited === day) { item.credited = null; item.progress = Math.max(0, item.progress - 1); }
  }
  item.hexedAt = Date.now();
  victim.farm.log.unshift({ ts: Date.now(), text: `Someone cast ${sp.name} ${sp.icon} on your ${def.name.toLowerCase()}!` });
  save('farm');
  return `${sp.name} cast on ${victim.name}'s ${def.name.toLowerCase()}. They'll never know it was you.`;
}

export function settleAll() {
  const day = today();
  Object.values(state.players).forEach((p) => settle(p, day));
}
