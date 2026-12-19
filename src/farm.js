// Farm rules: unlocking lands, planting, daily chores, growth, harvests, deaths and sabotage spells.
// A farm has six lands ("slots", see SLOTS in state.js). Money is called bread.
import { getPack, getItemDef, farmPacks } from './packs.js';
import { state, today, save, SLOTS, CORE_PACKS, currentSeason, START_BREAD, closedToday } from './state.js';

/** How many things fit on one land, by layout. */
export const LAYOUT_CELLS = { plots: 18, pond: 6, pasture: 6, cave: 6, shop: 6, lab: 6 };

export const SPELLS = {
  weeds: { name: 'Weed Whirl', icon: '🌿', target: 'other', desc: 'Covers one of their things in weeds. It stops growing until they pull them.' },
  drowsy: { name: 'Drowsy Dust', icon: '💤', target: 'other', desc: 'Sets one of their things back by a day of growth.' },
  thirst: { name: 'Thirsty Hex', icon: '🌵', target: 'other', desc: "Undoes today's watering (feeding...) on one of their things." },
  // (the id stays 'charm' so old saves keep their shields)
  charm: { name: 'Shield', icon: '🛡️', target: 'self', desc: 'Protects your own farm from the next spell or theft someone tries on it.' },
};
const SPELL_POOL = ['weeds', 'weeds', 'drowsy', 'drowsy', 'thirst', 'thirst', 'charm'];

const uid = () => Math.random().toString(36).slice(2, 9);

/** A land you can work on: unlocked and holding a pack that is installed. */
export const usable = (slot) => !!(slot && slot.unlocked && slot.packId && getPack(slot.packId));
export const capacity = (slot) => (usable(slot) ? LAYOUT_CELLS[getPack(slot.packId).layout] || 6 : 0);

/** Packs that can go on a wildcard land: every farm pack except the four core ones. */
export const wildcardPacks = () => farmPacks().filter((p) => !CORE_PACKS.includes(p.id));

/** Seasons: an item with a "seasons" list can only be planted during one of them (anything goes in the sandbox). */
export const inSeason = (def, season = currentSeason()) => !!(state.settings && state.settings.sandbox) || !def.seasons || !def.seasons.length || def.seasons.includes(season);

// ---------------------------------------------------------------- the sandbox (for trying things out)
// Unlimited bread, every land unlocked (the two wildcards become the supermarket and the coffee
// shop), one of everything on every land fully grown, and any crop can be planted in any season.
// Turning it off puts your real bread, farm, spells and cubicle back exactly as they were.
const SANDBOX_WILD = ['supermarket', 'coffee-shop'];

export function startSandbox(player) {
  if (state.settings.sandbox) return;
  const keep = ({ bread, farm, spells, decor, freePicks, customDecor }) => JSON.parse(JSON.stringify({ bread, farm, spells, decor, freePicks, customDecor }));
  state.settings.sandbox = { owner: player.id, backup: keep(player) };
  const day = today();
  const fallback = wildcardPacks().map((p) => p.id);
  player.farm.slots.forEach((slot, i) => {
    slot.unlocked = true;
    if (!SLOTS[i].packId) {
      const want = SANDBOX_WILD[i - 4];
      slot.packId = getPack(want) ? want : fallback.find((id) => !player.farm.slots.some((s) => s.packId === id)) || null;
      slot.items = []; slot.lastDone = {};
    }
    if (!usable(slot)) return;
    const pack = getPack(slot.packId);
    pack.items.forEach((def) => { // one of each, ready to harvest, every chore done today
      const cell = firstFreeCell(slot);
      if (cell < 0) return;
      const lastDone = {};
      def.chores.forEach((c) => { if (pack.chores[c].scope === 'zone') slot.lastDone[c] = day; else lastDone[c] = day; });
      slot.items.push({ uid: uid(), itemId: def.id, cell, bornDay: day - def.growDays, progress: def.growDays, credited: day, harvests: 0, lastDone, dead: false, weeds: false });
    });
  });
  Object.keys(SPELLS).forEach((s) => { player.spells[s] = Math.max(player.spells[s] || 0, 3); });
  save('sandbox'); // save() keeps the bread topped up while the sandbox is on
}

export function stopSandbox() {
  const sb = state.settings.sandbox;
  if (!sb) return;
  const p = state.players[sb.owner];
  if (p) Object.assign(p, sb.backup);
  delete state.settings.sandbox;
  save('sandbox');
}

/** New players start with just enough bread for the cheapest crop that can be planted right now. */
export function startBread() {
  const first = getPack(SLOTS[0].packId);
  const costs = ((first && first.items) || []).filter((i) => inSeason(i)).map((i) => i.cost);
  return costs.length ? Math.min(...costs) : START_BREAD;
}

function lastDoneFor(slot, item, choreId, def) {
  const v = def.scope === 'zone' ? slot.lastDone[choreId] : item.lastDone[choreId];
  // a land-wide chore (like compost) last done long ago doesn't count against something just
  // planted: it counts from the day it went in
  return v === undefined ? item.bornDay : Math.max(v, item.bornDay);
}

/**
 * Optional chores (like compost) aren't needed to grow or survive: they boost the harvest.
 * Doing one keeps it "fresh" for `every` work days; while it's fresh, the plant (or, for a
 * land-wide one, everything on the land) sells for `bonus` percent more.
 * Returns the total bonus percent for this item right now.
 */
export function harvestBonus(slot, item, day = today()) {
  const pack = usable(slot) && getPack(slot.packId);
  if (!pack) return 0;
  return Object.entries(pack.chores).reduce((n, [cid, c]) => n + (c.optional && c.bonus && freshFor(slot, cid, c, day, item) > 0 ? c.bonus : 0), 0);
}
/** How many more work days an optional chore stays fresh on this item (0 = it can be done again). */
export function freshFor(slot, cid, c, day = today(), item = null) {
  const last = c.scope === 'zone' ? slot.lastDone[cid] : item && item.lastDone[cid];
  return last === undefined || last === null ? 0 : Math.max(0, c.every - (day - last));
}
/** What a harvest of this item sells for right now, with its bonus (compost...). */
export const sellPrice = (slot, def, item) => Math.round(def.harvest.sell * (1 + harvestBonus(slot, item) / 100));

/** Every chore on an item with whether it's due today. Weeds show up as an extra chore. */
export function choresFor(slot, item, day = today()) {
  const pack = getPack(slot.packId);
  const def = getItemDef(slot.packId, item.itemId);
  if (!pack || !def) return [];
  const list = def.chores.map((cid) => {
    const c = pack.chores[cid];
    // optional (compost): "due" means it can be done again; never needed, never deadly
    if (c.optional) return { id: cid, def: c, last: c.scope === 'zone' ? slot.lastDone[cid] : item.lastDone[cid], due: freshFor(slot, cid, c, day, item) === 0, danger: false, optional: true };
    const last = lastDoneFor(slot, item, cid, c);
    // something just planted hasn't been watered (fed, ...) yet: its own chores are due right away
    const never = c.scope !== 'zone' && item.lastDone[cid] === undefined;
    return { id: cid, def: c, last, due: never || day - last >= c.every, danger: day - last >= c.dieAfter - 1 };
  });
  if (item.weeds) list.unshift({ id: '_weeds', def: { label: 'Pull weeds', scope: 'item' }, due: true, danger: false });
  return list;
}

/** How many chores are due on one land. */
export function dueCount(slot) {
  if (!usable(slot)) return 0;
  return slot.items.filter((i) => !i.dead).reduce((n, i) => n + choresFor(slot, i).filter((c) => c.due && !c.optional).length, 0);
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
      // repair: things that "died" sooner after planting than any chore allows were killed by
      // an old land-wide chore date (fixed in lastDoneFor): bring them back
      if (def && item.dead && !item.diedDay && day - item.bornDay < Math.min(...def.chores.filter((c) => !pack.chores[c].optional).map((c) => pack.chores[c].dieAfter))) {
        item.dead = false;
        player.farm.log.unshift({ ts: Date.now(), text: `Your ${def.name.toLowerCase()} is fine after all! 🌱` });
      }
      if (!def || item.dead) continue;
      if (player.demo) { // demo teammates are diligent
        def.chores.forEach((c) => { if (pack.chores[c].scope === 'zone') slot.lastDone[c] = day; else item.lastDone[c] = day; });
        item.weeds = false;
      }
      const chores = choresFor(slot, item, day).filter((c) => !c.optional); // (optional ones only boost the harvest)
      if (chores.some((c) => c.id !== '_weeds' && day - c.last >= c.def.dieAfter)) {
        item.dead = true;
        item.diedDay = day;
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
  const closed = closedToday();
  if (closed) throw new Error(`TC is closed today (${closed === 'Weekend' ? 'the weekend' : closed}). Nothing grows or dries out, so there's nothing to do.`);
  if (choreId === '_weeds') { item.weeds = false; }
  else {
    const c = pack.chores[choreId];
    // some chores cost bread (compost has to be bought); a land-wide one is paid once for the land
    if (c.cost && !(c.scope === 'zone' && slot.lastDone[choreId] === day)) {
      if (player.bread < c.cost) throw new Error(`${c.label} costs ${c.cost} 🍞 and you have ${player.bread} 🍞.`);
      player.bread -= c.cost;
    }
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

/**
 * Do every due chore, on one land (slotIdx) or the whole farm (null).
 * Returns { n: chores done, spells: spells found, done: [what was done, like "Water carrot"],
 * uids: the items cared for, grew: names of things that grew a day because of it,
 * empty: true if there was nothing on the land(s) at all }.
 */
export function doAllChores(player, onlySlot = null, onlyChore = null) {
  let n = 0; const spells = [], done = [], uids = [], grew = [], paid = new Set();
  let any = false, spent = 0;
  const closed = closedToday();
  if (closed) return { n, spells, done, uids, grew, empty: false, spent, skipped: [], closed };
  const inScope = (si) => onlySlot === null || si === onlySlot;
  const before = new Map(); // progress before, to tell what grew
  player.farm.slots.forEach((slot, si) => { if (usable(slot) && inScope(si)) slot.items.forEach((i) => before.set(i, i.progress)); });
  player.farm.slots.forEach((slot, si) => {
    if (!usable(slot) || !inScope(si)) return;
    slot.items.forEach((item) => {
      if (item.dead) return;
      any = true;
      const def = getItemDef(slot.packId, item.itemId);
      choresFor(slot, item).filter((c) => c.due && (!onlyChore || c.id === onlyChore)).forEach((c) => {
        if (c.id !== '_weeds' && getPack(slot.packId).chores[c.id].scope === 'zone' && slot.lastDone[c.id] === today()) return;
        // chores that cost bread are only done when asked for by name (its own button)
        if (c.def.cost && onlyChore !== c.id) { paid.add(c.def.label); return; }
        if (c.def.cost) { if (player.bread < c.def.cost) { paid.add(c.def.label); return; } spent += c.def.cost; }
        const s = doChore(player, si, item.uid, c.id); n++;
        done.push(`${c.def.label} (${def ? def.name.toLowerCase() : 'it'})`);
        if (!uids.includes(item.uid)) uids.push(item.uid);
        if (s) spells.push(s);
      });
    });
  });
  before.forEach((p, item) => { if (item.progress > p) { const slot = player.farm.slots.find((s) => s.items.includes(item)); const d = slot && getItemDef(slot.packId, item.itemId); if (d) grew.push(d.name.toLowerCase()); } });
  return { n, spells, done, uids, grew, empty: !any, spent, skipped: [...paid] };
}

/** How many things on a land need this chore today (a land-wide one counts as 1). */
export function dueFor(slot, choreId) {
  if (!usable(slot)) return 0;
  const c = getPack(slot.packId).chores[choreId];
  // (for compost: 1 when it can be done again and something is growing there)
  const n = slot.items.filter((i) => !i.dead && choresFor(slot, i).some((x) => x.id === choreId && x.due)).length;
  return c && c.scope === 'zone' ? Math.min(n, 1) : n;
}

// ---------------------------------------------------------------- stealing
// You can sneak onto someone's farm and take one thing that's ready to harvest: one theft per
// person per work week (so you could take one from everyone). A Shield stops it.
const stealWeek = () => Math.floor(today() / 5);
/** Whether thief can still steal from victim this week. */
export const canStealFrom = (thief, victim) => thief.id !== victim.id && (thief.steals || {})[victim.id] !== stealWeek();
/** Steal a ready item. Returns a message for the thief. */
export function stealItem(thief, victim, slotIdx, itemUid) {
  if (!canStealFrom(thief, victim)) throw new Error(`You already took something from ${victim.name} this week.`);
  const slot = victim.farm.slots[slotIdx];
  const item = slot.items.find((i) => i.uid === itemUid);
  const def = item && getItemDef(slot.packId, item.itemId);
  if (!def || !isReady(item, def)) throw new Error("There's nothing ready to take there.");
  thief.steals = thief.steals || {};
  thief.steals[victim.id] = stealWeek(); // a try counts, even if a shield stops it
  if (victim.farm.shield > 0) {
    victim.farm.shield -= 1;
    victim.farm.log.unshift({ ts: Date.now(), text: `Your Shield stopped someone from stealing your ${def.name.toLowerCase()}! 🛡️` });
    save('farm');
    return `Blocked! ${victim.name}'s farm had a Shield. 🛡️`;
  }
  const gain = sellPrice(slot, def, item); // (their compost makes it worth more to you too)
  thief.bread += gain;
  takeHarvest(slot, item, def);
  victim.farm.log.unshift({ ts: Date.now(), text: `Someone stole your ${def.harvest.name}! 🕵️` });
  save('farm');
  return `You snuck off with ${victim.name}'s ${def.harvest.name} (+${gain} 🍞). They'll never know it was you.`;
}

export function harvest(player, slotIdx, itemUid) {
  const slot = player.farm.slots[slotIdx];
  const item = slot.items.find((i) => i.uid === itemUid);
  const def = getItemDef(slot.packId, item.itemId);
  if (!isReady(item, def)) throw new Error('Not ready yet.');
  const gain = sellPrice(slot, def, item); // (more while its compost is fresh)
  player.bread += gain;
  takeHarvest(slot, item, def);
  save('farm');
  return gain;
}

/**
 * One harvest comes off an item: a "once" item is gone; a "repeat" one stays, unless it has a
 * harvest limit ("times") and that was its last one (a plant that's done for the season).
 */
export function takeHarvest(slot, item, def) {
  if (def.harvest.mode === 'once') { slot.items = slot.items.filter((i) => i !== item); return; }
  item.harvests = (item.harvests || 0) + 1;
  if (def.harvest.times && item.harvests >= def.harvest.times) slot.items = slot.items.filter((i) => i !== item);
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
    victim.farm.log.unshift({ ts: Date.now(), text: `Your Shield blocked someone's ${sp.name}! 🛡️` });
    save('farm');
    return `Blocked! ${victim.name} had a Shield. 🛡️`;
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
