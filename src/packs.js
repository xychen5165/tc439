// Loads the built-in packs from src/packs/*.json plus any packs pasted in Settings,
// and checks every pack against the format described in docs/PACKS.md.

const builtIn = Object.values(import.meta.glob('./packs/*.json', { eager: true, import: 'default' }));

export const LAYOUTS = ['plots', 'pond', 'pasture', 'cave', 'shop', 'lab'];
const SEASON_IDS = ['spring', 'summer', 'fall', 'winter'];
export const SLOTS = ['desk', 'wall', 'floor'];
export const MAT_ROWS = 10; // only mats (rugs, flat things) go on the floor: at most this tall
const MAX_SPRITE = 24;
const ID = /^[a-z0-9][a-z0-9-]{0,31}$/;
const HEX = /^#[0-9a-fA-F]{6}$/;

function checkSprite(s, where, errs) {
  if (!s || typeof s !== 'object') return errs.push(`${where}: sprite is missing`);
  if (!s.palette || typeof s.palette !== 'object') errs.push(`${where}: sprite needs a "palette" object`);
  if (!Array.isArray(s.rows) || !s.rows.length) return errs.push(`${where}: sprite needs a "rows" array`);
  if (s.rows.length > MAX_SPRITE) errs.push(`${where}: sprite is ${s.rows.length} rows tall (max ${MAX_SPRITE})`);
  for (const [k, v] of Object.entries(s.palette || {})) {
    if (k.length !== 1 || k === '.' || k === ' ') errs.push(`${where}: palette key "${k}" must be one character, not "." or space`);
    if (!HEX.test(v)) errs.push(`${where}: palette colour "${v}" must look like #a1b2c3`);
  }
  s.rows.forEach((row, i) => {
    if (typeof row !== 'string') return errs.push(`${where}: row ${i + 1} must be a string`);
    if (row.length > MAX_SPRITE) errs.push(`${where}: row ${i + 1} is ${row.length} wide (max ${MAX_SPRITE})`);
    for (const ch of row) if (ch !== '.' && ch !== ' ' && !(s.palette || {})[ch]) {
      errs.push(`${where}: row ${i + 1} uses "${ch}" which is not in the palette`);
      break;
    }
  });
}

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** Returns a list of human-readable problems. An empty list means the pack is fine. */
export function validatePack(p) {
  const errs = [];
  if (!p || typeof p !== 'object' || Array.isArray(p)) return ['The pack must be a JSON object { ... }'];
  if (!ID.test(p.id || '')) errs.push('"id" must be lowercase letters, numbers or dashes (max 32)');
  if (typeof p.name !== 'string' || !p.name.trim() || p.name.length > 40) errs.push('"name" is required (max 40 characters)');
  const items = p.items || [];
  const decos = p.decorations || [];
  if (!items.length && !decos.length) errs.push('A pack needs at least one entry in "items" or "decorations"');
  if (items.length) {
    if (!LAYOUTS.includes(p.layout)) errs.push(`"layout" must be one of ${LAYOUTS.join(', ')} when the pack has items`);
    if (!p.chores || typeof p.chores !== 'object' || !Object.keys(p.chores).length) errs.push('"chores" is required when the pack has items');
  }
  if (p.spellChance !== undefined && !num(p.spellChance, 0, 0.5)) errs.push('"spellChance" must be between 0 and 0.5');
  if (p.catalogName !== undefined && (typeof p.catalogName !== 'string' || p.catalogName.length > 40)) errs.push('"catalogName" must be text (max 40 characters)');
  const cats = p.categories || [];
  if (p.categories !== undefined && (!Array.isArray(cats) || cats.some((c) => !c || !ID.test(c.id || '') || typeof c.name !== 'string' || !c.name))) errs.push('"categories" must be a list of { "id", "name", "icon" } (ids are lowercase letters, numbers or dashes)');
  for (const [cid, c] of Object.entries(p.chores || {})) {
    const w = `chore "${cid}"`;
    if (!ID.test(cid)) errs.push(`${w}: id must be lowercase letters, numbers or dashes`);
    if (!c || typeof c !== 'object') { errs.push(`${w}: must be an object`); continue; }
    if (typeof c.label !== 'string' || !c.label) errs.push(`${w}: "label" is required`);
    if (!num(c.every, 1, 14)) errs.push(`${w}: "every" must be 1 to 14 days`);
    if (!c.optional && !num(c.dieAfter, (c.every || 1) + 1, 30)) errs.push(`${w}: "dieAfter" must be more than "every" (max 30)`);
    if (c.optional !== undefined && typeof c.optional !== 'boolean') errs.push(`${w}: "optional" must be true or false`);
    if (c.bonus !== undefined && !num(c.bonus, 0, 200)) errs.push(`${w}: "bonus" must be a percent from 0 to 200`);
    if (c.scope && !['item', 'zone'].includes(c.scope)) errs.push(`${w}: "scope" must be "item" or "zone"`);
    if (c.cost !== undefined && !num(c.cost, 0, 10000)) errs.push(`${w}: "cost" must be a number of bread from 0`);
    checkSprite(c.icon, `${w} icon`, errs);
  }
  const seen = new Set();
  items.forEach((it, i) => {
    const w = `item ${i + 1} (${it.id || '?'})`;
    if (!ID.test(it.id || '')) errs.push(`${w}: "id" must be lowercase letters, numbers or dashes`);
    if (seen.has(it.id)) errs.push(`${w}: duplicate id`);
    seen.add(it.id);
    if (typeof it.name !== 'string' || !it.name) errs.push(`${w}: "name" is required`);
    if (it.desc !== undefined && (typeof it.desc !== 'string' || it.desc.length > 200)) errs.push(`${w}: "desc" must be text (max 200 characters)`);
    if (it.category !== undefined && !(Array.isArray(cats) && cats.some((c) => c && c.id === it.category))) errs.push(`${w}: "category" must be one of the ids in "categories"`);
    if (!num(it.cost, 0, 100000)) errs.push(`${w}: "cost" must be a number from 0`);
    if (!num(it.growDays, 1, 60)) errs.push(`${w}: "growDays" must be 1 to 60`);
    if (!Array.isArray(it.chores) || !it.chores.length) errs.push(`${w}: "chores" must list at least one chore id`);
    else it.chores.forEach((c) => { if (!(p.chores || {})[c]) errs.push(`${w}: chore "${c}" is not defined in "chores"`); });
    const h = it.harvest;
    if (!h || typeof h !== 'object') errs.push(`${w}: "harvest" is required`);
    else {
      if (!['once', 'repeat'].includes(h.mode)) errs.push(`${w}: harvest "mode" must be "once" or "repeat"`);
      if (h.mode === 'repeat' && !num(h.every, 1, 30)) errs.push(`${w}: harvest "every" must be 1 to 30 days`);
      if (h.times !== undefined && (h.mode !== 'repeat' || !num(h.times, 1, 100))) errs.push(`${w}: harvest "times" (1 to 100) is only for repeat harvests`);
      if (!num(h.sell, 0, 100000)) errs.push(`${w}: harvest "sell" must be a number`);
      if (h.icon) checkSprite(h.icon, `${w} harvest icon`, errs);
    }
    if (it.seasons !== undefined && (!Array.isArray(it.seasons) || !it.seasons.length || it.seasons.some((s) => !SEASON_IDS.includes(s)))) errs.push(`${w}: "seasons" must list one or more of ${SEASON_IDS.join(', ')}`);
    if (it.motion && !['none', 'swim', 'wander', 'sway'].includes(it.motion)) errs.push(`${w}: "motion" must be none, swim, wander or sway`);
    const sp = it.sprites;
    if (!sp || !Array.isArray(sp.stages) || !sp.stages.length) errs.push(`${w}: "sprites.stages" needs at least one sprite`);
    else sp.stages.forEach((s, k) => checkSprite(s, `${w} stage ${k + 1}`, errs));
    if (sp) checkSprite(sp.ready, `${w} ready sprite`, errs);
    if (sp && sp.dead) checkSprite(sp.dead, `${w} dead sprite`, errs);
  });
  const dseen = new Set();
  decos.forEach((d, i) => {
    const w = `decoration ${i + 1} (${d.id || '?'})`;
    if (!ID.test(d.id || '')) errs.push(`${w}: "id" must be lowercase letters, numbers or dashes`);
    if (dseen.has(d.id)) errs.push(`${w}: duplicate id`);
    dseen.add(d.id);
    if (typeof d.name !== 'string' || !d.name) errs.push(`${w}: "name" is required`);
    if (!num(d.cost, 0, 100000)) errs.push(`${w}: "cost" must be a number from 0`);
    if (!SLOTS.includes(d.slot)) errs.push(`${w}: "slot" must be desk, wall or floor`);
    checkSprite(d.sprite, w, errs);
    if (d.slot === 'floor' && d.sprite && Array.isArray(d.sprite.rows) && d.sprite.rows.length > MAT_ROWS) errs.push(`${w}: only mats go on the floor: a floor sprite can be at most ${MAT_ROWS} rows tall`);
  });
  return errs.slice(0, 25);
}

let registry = new Map();

export function loadPacks(customPacks = []) {
  registry = new Map();
  for (const p of builtIn) {
    const errs = validatePack(p);
    if (errs.length) console.warn(`Pack ${p.id} has problems`, errs);
    else registry.set(p.id, { ...p, builtIn: true });
  }
  for (const p of customPacks) {
    if (registry.has(p.id) && registry.get(p.id).builtIn) continue;
    if (!validatePack(p).length) registry.set(p.id, { ...p, builtIn: false });
  }
  return registry;
}

export const getPack = (id) => registry.get(id);
export const allPacks = () => [...registry.values()];
export const farmPacks = () => allPacks().filter((p) => (p.items || []).length);
export function getItemDef(packId, itemId) {
  const p = registry.get(packId);
  return p && (p.items || []).find((i) => i.id === itemId);
}
export function getDecoration(ref) {
  if (!ref) return null;
  const [packId, id] = ref.split('/');
  const p = registry.get(packId);
  const d = p && (p.decorations || []).find((x) => x.id === id);
  return d ? { ...d, ref, packId } : null;
}
export function allDecorations() {
  return allPacks().flatMap((p) => (p.decorations || []).map((d) => ({ ...d, ref: `${p.id}/${d.id}`, packId: p.id, packName: p.name })));
}
