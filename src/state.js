// Game state. This first version keeps everything in this browser (localStorage).
// A later version swaps this file's load/save for a shared database.
import { randomLook } from './character.js';
import { rng } from './pixel.js';
import { closedWhy, holidaysBefore } from './holidays.js';

const KEY = 'tc439-office-v1';
const VERSION = 3;
export const START_BREAD = 40; // fallback; new players get enough for the cheapest crop in season
export const FREE_PICKS = 2; // free decorations every new player gets
export const uid = () => Math.random().toString(36).slice(2, 10);

// Where each status puts you: desk / eat (at your desk), station (the computer workstation),
// ad (the AD Workstation), seat (a round-table stool), table (chatting: see placeChatters),
// coffee (the counter), window (the small window), null = not in the room.
export const STATUSES = [
  { id: 'working', label: 'Working', icon: '💻', place: 'desk' },
  { id: 'food', label: 'Food break', icon: '🍜', place: 'eat' },
  { id: 'break', label: 'Break', icon: '🌤️', place: null },
  { id: 'coffee', label: 'Coffee break', icon: '☕', place: 'coffee' },
  { id: 'wfh', label: 'Working from home', icon: '🏠', place: null },
  { id: 'ooo', label: 'Out of office', icon: '🏝️', place: null },
  { id: 'tc', label: 'Working at the computer workstation', icon: '🖥️', place: 'station' },
  { id: 'ad', label: 'Working at the AD Workstation', icon: '🖱️', place: 'ad' },
  { id: 'secret', label: 'On a mission', icon: '🕶️', place: null },
  { id: 'bathroom', label: 'Bathroom break', icon: '🚻', place: null },
  { id: 'chatting', label: 'Chatting', icon: '💬', place: 'table' },
  { id: 'playing', label: 'On my phone', icon: '📱', place: 'desk' }, // (the id stays 'playing' so old saves keep working)
  { id: 'pondering', label: 'Pondering', icon: '🤔', place: 'desk' },
  { id: 'table', label: 'At the round table', icon: '🪑', place: 'seat' }, // (alone: chilling; with others: a chat; see statusLine)
  { id: 'window', label: 'Philosophizing life', icon: '🪟', place: 'window' },
];
STATUSES.forEach((s) => { s.inRoom = !!s.place; });
export const STATUS_GROUPS = [
  { id: 'work', label: 'Working', ids: ['working', 'tc', 'ad', 'wfh', 'secret'] },
  { id: 'breaks', label: 'Breaks', ids: ['food', 'coffee', 'break', 'bathroom'] },
  { id: 'social', label: 'Around the office', ids: ['chatting', 'table', 'playing', 'pondering', 'window'] },
  { id: 'away', label: 'Away', ids: ['ooo'] },
];
export const statusById = (id) => STATUSES.find((s) => s.id === id) || STATUSES[0];
// statuses from the first version, mapped to the new list
const OLD_STATUS = { desk: 'working', eating: 'food', station: 'tc', meeting: 'chatting', food: 'food', tc: 'tc', ooo: 'ooo', secret: 'secret' };

// The six lands on every farm, in the order of the sketch's 2 x 3 grid.
// Only the first starts unlocked; the others cost bread. The last two are wildcards:
// once unlocked, the player picks any pack that isn't one of the first four.
export const SLOTS = [
  { id: 'farm', name: 'Farm', packId: 'garden', cost: 0 },
  { id: 'pond', name: 'Fish pond', packId: 'pond', cost: 120 },
  { id: 'ranch', name: 'Ranch', packId: 'ranch', cost: 250 },
  { id: 'nature', name: 'Natural resources', packId: 'mine', cost: 400 },
  { id: 'wild1', name: 'Wildcard', packId: null, cost: 650 },
  { id: 'wild2', name: 'Wildcard', packId: null, cost: 1000 },
];
export const CORE_PACKS = SLOTS.map((s) => s.packId).filter(Boolean);

export function freshSlots() {
  return SLOTS.map((s, i) => ({ packId: s.packId, unlocked: i === 0, lastDone: {}, items: [] }));
}

const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export let state = load();

function fresh() {
  return { v: VERSION, meId: null, invite: null, players: {}, settings: { showDemo: true, dayOffset: 0 }, customPacks: [], whiteboard: null, plantLog: [] };
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v === VERSION) {
      for (const p of Object.values(s.players || {})) { // (roles and check-ins came later)
        if (p.demo && !p.role) p.role = 'Demo teammate';
        if (p.demo && !p.checkIn) p.checkIn = demoCheckIn(p.name);
        if (p.demo && !p.firstIn) p.firstIn = { days: Math.floor(rng('first' + p.name)() * 12), last: null };
        if (p.status === 'plants') p.status = 'working'; // (watering plants stopped being a status)
      }
      s.plantLog = s.plantLog || [];
      return s;
    }
    if (s && s.v === 1) return migrate2(migrate1(s));
    if (s && s.v === 2) return migrate2(s);
  } catch (e) { /* ignore broken saves */ }
  return fresh();
}

/** Version 1 saves: coins become bread, the four free plots become the six lands, old statuses map to new ones. */
function migrate1(s) {
  for (const p of Object.values(s.players || {})) {
    p.bread = p.coins ?? START_BREAD;
    delete p.coins;
    p.status = OLD_STATUS[p.status] || 'working';
    const slots = freshSlots();
    let wild = 4;
    for (const z of (p.farm && p.farm.zones) || []) {
      if (!z) continue;
      let i = SLOTS.findIndex((sl) => sl.packId === z.packId);
      if (i < 0) { if (wild > 5) continue; i = wild++; }
      const slot = slots[i];
      if (slot.items.length) continue;
      Object.assign(slot, { packId: z.packId, unlocked: true, lastDone: z.lastDone || {}, items: z.items || [] });
    }
    p.farm = { slots, log: (p.farm && p.farm.log) || [], shield: (p.farm && p.farm.shield) || 0 };
  }
  s.settings = { weather: null, ...s.settings };
  s.invite = s.invite || null;
  s.v = 2;
  return s;
}

/**
 * Version 2 saves: decorations become things you own and can move around. Free starter
 * decorations go away (everyone starts with an empty cubicle and 2 free picks); anything
 * that was bought is kept and stays on display. Demo teammates are made again.
 */
function migrate2(s) {
  const spots = { desk1: [40, 94], desk2: [160, 94], wall: [40, 40], floor: [40, 129] };
  for (const [id, p] of Object.entries(s.players || {})) {
    if (p.demo) { delete s.players[id]; continue; }
    const old = p.decor && !Array.isArray(p.decor) ? p.decor : {};
    const owned = new Set(p.ownedDecor || []);
    p.decor = Object.entries(old).filter(([, ref]) => ref && owned.has(ref)).map(([slot, ref]) => ({ uid: uid(), ref, x: spots[slot][0], y: spots[slot][1], placed: true }));
    delete p.ownedDecor;
    p.freePicks = p.freePicks ?? FREE_PICKS;
    p.customDecor = p.customDecor || [];
  }
  if (s.settings) delete s.settings.weather;
  s.whiteboard = s.whiteboard || null;
  s.v = VERSION;
  return s;
}


// ---- the office whiteboard: what's on it lasts until midnight, then the board is clean again
const dateKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Today's whiteboard (a PNG data URL), or null if nothing has been written on it today. */
export function whiteboardToday() {
  const w = state.whiteboard;
  return w && typeof w === 'object' && w.day === dateKey() ? w.image : null;
}
export function setWhiteboard(image) {
  state.whiteboard = image ? { day: dateKey(), image } : null;
  save('whiteboard');
}

export const SANDBOX_BREAD = 999999; // "unlimited" bread while the sandbox is on (see farm.js)

export function save(reason = 'change') {
  const sb = state.settings && state.settings.sandbox;
  if (sb && state.players[sb.owner]) state.players[sb.owner].bread = SANDBOX_BREAD;
  lineCache = null;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('Could not save', e); }
  listeners.forEach((fn) => fn(reason));
}

export function resetAll() {
  const invite = state.invite; // starting over keeps your invite, so you don't need the code again
  localStorage.removeItem(KEY);
  state = fresh();
  state.invite = invite;
  seedDemo();
  save('reset');
}

export function replaceState(next) {
  if (next && next.v === 1) next = migrate1(next);
  if (next && next.v === 2) next = migrate2(next);
  if (!next || next.v !== VERSION || typeof next.players !== 'object') throw new Error('That file is not a Room 439 save.');
  next.invite = state.invite;
  state = next;
  save('reset');
}

// ---- days: the farm and the office plants count work days only. TC is closed on weekends and
// holidays (src/holidays.js), so nothing grows, dries out or dies then: a closed day has the same
// number as the next open day.
export function workday(ts = Date.now()) {
  const d = new Date(ts);
  const days = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2024, 0, 1)) / 864e5);
  const weeks = Math.floor(days / 7), rem = days - weeks * 7; // 2024-01-01 was a Monday
  return weeks * 5 + Math.min(rem, 5) - holidaysBefore(d);
}
/**
 * Why TC is closed right now ('Weekend' or a holiday's name), or null when it's open.
 * Settings → Testing → "Keep the office open..." keeps it open for testing.
 */
export const closedToday = (d = new Date()) => (state.settings.demoAfterHours ? null : closedWhy(d));
export const today = () => workday() + (state.settings.dayOffset || 0);

// ---- check-ins: the first time you open the game on a (calendar) day, you're checked in.
const calendarDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const checkInDays = (p) => (p.checkIn && p.checkIn.days) || 0;
// ---- the office plants: anyone can water them (each once a day); a week of history is kept.
export const PLANT_IDS = ['alocasia', 'cactus', 'spider'];
const WEEK = 7 * 864e5;
const dayStart = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
/**
 * Made-up waterings by the demo teammates on the past days (never today, so today's watering
 * is left for you), so the history and the ranking have something in them.
 */
function demoWaterings(now = Date.now()) {
  if (!state.settings.showDemo) return [];
  const demos = Object.values(state.players).filter((p) => p.demo).sort((a, b) => a.name.localeCompare(b.name));
  if (!demos.length) return [];
  const out = [];
  for (let back = 1; back <= 7; back++) {
    const day = new Date(dayStart(now) - back * 864e5 + 12 * 36e5); // midday, that day
    if (closedWhy(day)) continue; // nobody waters on weekends or holidays
    for (const plant of PLANT_IDS) {
      const r = rng(plant + ':' + calendarDay(day));
      if (r() < 0.25) continue; // nobody got to it that day
      const who = demos[Math.floor(r() * demos.length)];
      out.push({ plant, by: who.id, at: dayStart(day.getTime()) + (9 + Math.floor(r() * 7)) * 36e5 + Math.floor(r() * 60) * 6e4, demo: true });
    }
  }
  return out;
}
/** Every watering in the past week (of one plant, or all), newest first. */
export function plantHistory(plantId = null, now = Date.now()) {
  const all = [...(state.plantLog || []), ...demoWaterings(now)].filter((w) => now - w.at < WEEK && state.players[w.by]);
  return all.filter((w) => !plantId || w.plant === plantId).sort((a, b) => b.at - a.at);
}
/**
 * The game work day a watering counts for. Waterings remember the game day (`day`, which
 * includes Settings → Testing → Skip to the next work day); older ones and the demo
 * teammates' use their real date.
 */
const wateringDay = (w) => (w.day ?? workday(w.at));
/** Who watered this plant today (the entry), or null: a plant only needs it once a day. */
export const wateredToday = (plantId, now = Date.now()) => plantHistory(plantId, now).find((w) => wateringDay(w) === today()) || null;
/** p has watered the plant: logged (the log keeps a little over a week). */
export function waterPlant(plantId, p) {
  const now = Date.now();
  state.plantLog = (state.plantLog || []).filter((w) => now - w.at < WEEK + 864e5);
  state.plantLog.push({ plant: plantId, by: p.id, at: now, day: today() });
  const rec = plantRec(plantId);
  rec.last = now;
  rec.lastDay = today();
}

// ---- the watering can: it lives on the floor under the small window. You pick it up to water
// the plants (one person holds it at a time) and put it back when you're done.
export const canHolder = () => (state.canBy && state.players[state.canBy]) || null;
/** Pick up the can. False if someone else has it. */
export function grabCan(p) {
  const h = canHolder();
  if (h && h.id !== p.id) return false;
  state.canBy = p.id;
  return true;
}
export function returnCan() { state.canBy = null; }
// ---- plants dying of thirst. Counted in work days (weekends don't count, like the farm).
// thirsty / wilting / dies = work days without water before each stage. Watering a thirsty or
// wilting plant brings it right back; a dead one has to be replanted.
export const PLANT_CARE = {
  alocasia: { thirsty: 2, wilting: 3, dies: 5 }, // likes its soil kept moist: a week without water kills it
  spider: { thirsty: 3, wilting: 5, dies: 8 }, // tough, but not that tough: about a week and a half
  cactus: { thirsty: 7, wilting: 12, dies: 20 }, // stores water: about a month
};
export const REPLANT_COST = 30; // bread, to buy a new plant when one dies
const plantRec = (id) => {
  state.plants = state.plants || {};
  return (state.plants[id] = state.plants[id] || { since: Date.now(), sinceDay: today() }); // (new plants start freshly watered)
};
/**
 * The game work day it last got water (or was planted): your waterings, and the demo
 * teammates' on past days. In game days, so skipping days for testing works.
 */
function lastWateredDay(id) {
  const rec = plantRec(id);
  const planted = rec.sinceDay ?? workday(rec.since || 0);
  let last = Math.max(planted, rec.lastDay ?? (rec.last ? workday(rec.last) : -Infinity));
  demoWaterings().forEach((w) => { if (w.plant === id && w.at > (rec.since || 0)) last = Math.max(last, workday(w.at)); });
  return last;
}
/**
 * How a plant is doing: { stage: 'ok' | 'thirsty' | 'wilting' | 'dead', dry: work days since its
 * last water, care: its PLANT_CARE }. Once dead it stays dead (until replanted).
 */
export function plantHealth(id) {
  const care = PLANT_CARE[id];
  const rec = plantRec(id);
  const dry = Math.max(0, today() - lastWateredDay(id));
  if (rec.dead || dry >= care.dies) { if (!rec.dead) rec.dead = Date.now(); return { stage: 'dead', dry, care }; }
  return { stage: dry >= care.wilting ? 'wilting' : dry >= care.thirsty ? 'thirsty' : 'ok', dry, care };
}
/** Buy a new plant to replace a dead one. False if p can't afford it. */
export function replant(id, p) {
  if (p.bread < REPLANT_COST) return false;
  p.bread -= REPLANT_COST;
  state.plants[id] = { since: Date.now(), sinceDay: today() };
  return true;
}

/** For testing: forget today's waterings (every plant needs water again) and put the can back. */
export function resetTodayWatering() {
  const start = dayStart(Date.now());
  state.plantLog = (state.plantLog || []).filter((w) => w.at < start && wateringDay(w) !== today());
  // (their last watering goes back to before today)
  Object.entries(state.plants || {}).forEach(([id, rec]) => {
    const prev = state.plantLog.filter((w) => w.plant === id);
    rec.last = prev.length ? Math.max(...prev.map((w) => w.at)) : 0;
    rec.lastDay = prev.length ? Math.max(...prev.map(wateringDay)) : undefined;
  });
  Object.values(state.players).forEach((p) => { delete p.watering; });
  state.canBy = null;
}
/** How many times each person watered a plant in the past week: { playerId: count }. */
export function waterCounts(now = Date.now()) {
  const n = {};
  plantHistory(null, now).forEach((w) => { n[w.by] = (n[w.by] || 0) + 1; });
  return n;
}

// ---- first in: whoever checks in first on a day gets confetti, and it counts for a ranking.
/** When a demo teammate "arrives" on a day: somewhere between 7:00 and 9:30, different each day. */
function demoArrival(p, d = new Date()) {
  const r = rng('arrive:' + p.name + ':' + calendarDay(d));
  const t = new Date(d); t.setHours(7, 0, 0, 0);
  return t.getTime() + Math.floor(r() * 150) * 6e4;
}
/** Everyone who has come in today, with the time: [{ p, at }], earliest first. */
export function arrivalsToday(now = new Date()) {
  const day = calendarDay(now), closed = !!closedWhy(now); // (weekends and holidays: nobody comes in)
  const out = [];
  for (const p of Object.values(state.players)) {
    if (p.demo) {
      if (!state.settings.showDemo || closed) continue;
      const at = demoArrival(p, now);
      if (at <= now.getTime()) out.push({ p, at });
    } else if (p.checkIn && p.checkIn.last === day && p.checkIn.at) out.push({ p, at: p.checkIn.at });
  }
  return out.sort((a, b) => a.at - b.at);
}
/** Who came in first today (a player), or null. */
export const firstInToday = (now = new Date()) => (arrivalsToday(now)[0] || {}).p || null;
/** How many days they were the first one in. (Demo teammates have a made-up count.) */
export const firstInDays = (p) => (p.firstIn && p.firstIn.days) || 0;

/**
 * Checks p in for today: that's when they start working (their status becomes Working).
 * Returns { days: their new check-in total, first: were they the first one in today }, or
 * null if they were already checked in today.
 */
export function checkIn(p) {
  const d = calendarDay();
  if (p.checkIn && p.checkIn.last === d) return null;
  if (closedToday()) return null; // TC is closed (weekend or holiday): no check-in
  const first = !arrivalsToday().some((a) => a.p.id !== p.id); // nobody else in yet today
  p.checkIn = { days: checkInDays(p) + 1, last: d, at: Date.now() };
  p.status = 'working'; p.statusAt = Date.now(); p.chatWith = null; p.chatBy = null;
  if (first) p.firstIn = { days: firstInDays(p) + 1, last: d };
  return { days: p.checkIn.days, first };
}

// ---- seasons: crops are planted by the real-world season (northern hemisphere).
export const SEASONS = [
  { id: 'spring', name: 'Spring', icon: '🌱' }, { id: 'summer', name: 'Summer', icon: '☀️' },
  { id: 'fall', name: 'Fall', icon: '🍂' }, { id: 'winter', name: 'Winter', icon: '❄️' },
];
export function currentSeason(date = new Date()) {
  // testing: Settings → Testing can pretend it's another season (the scenery and the seed catalog follow)
  const fake = state.settings && state.settings.seasonOverride;
  if (fake) return fake;
  const m = date.getMonth(); // 0 = January
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  if (m >= 8 && m <= 10) return 'fall';
  return 'winter';
}

export const me = () => state.players[state.meId] || null;
export const players = () => Object.values(state.players).filter((p) => !p.demo || state.settings.showDemo);

/** bread: what they start with (the game passes the price of the cheapest crop in season). */
export function newPlayer({ name, look, demo = false, bread = START_BREAD }) {
  const id = (demo ? 'demo-' : 'p-') + uid();
  const p = {
    id, name, look, demo, deskId: null,
    decor: [], freePicks: FREE_PICKS, customDecor: [], // the cubicle starts empty
    status: 'working', statusAt: Date.now(), bread, spells: {},
    farm: { slots: freshSlots(), log: [], shield: 0 }, joined: Date.now(),
  };
  state.players[id] = p;
  return p;
}

export function deskOwner(deskId) {
  return Object.values(state.players).find((p) => p.deskId === deskId && (!p.demo || state.settings.showDemo));
}

// ---- demo teammates so the room isn't empty while you try things out
const DEMO = [
  { name: 'Ashley', desk: 'ashley', role: 'Demo teammate' },
  { name: 'Parker', desk: 'parker', role: 'Demo teammate' },
  { name: 'Pixel Pat', desk: 'top2', role: 'Demo teammate' },
  { name: 'Byte Bea', desk: 'bot1', role: 'Demo teammate' },
  { name: 'Cache Kai', desk: 'bot3', role: 'Demo teammate' },
  // three more, so every desk is taken (TC is 9 people: you and 8 teammates, one desk each)
  { name: 'Router Rae', desk: 'top1', role: 'Demo teammate' },
  { name: 'Kernel Kim', desk: 'top3', role: 'Demo teammate' },
  { name: 'Docker Dee', desk: 'bot2', role: 'Demo teammate' },
];
// One entry per land: null = still locked, otherwise [packId, item ids].
const DEMO_FARMS = [
  [['garden', ['carrot', 'tomato', 'sunflower', 'carrot', 'tomato']], ['pond', ['goldfish', 'koi']], null, null, null, null],
  [['garden', ['garlic', 'kale']], ['pond', []], ['ranch', ['chicken', 'sheep', 'cow']], ['mine', ['copper', 'iron']], null, null],
  [['garden', ['pumpkin', 'sunflower', 'carrot']], ['pond', ['goldfish']], ['ranch', ['chicken']], ['mine', ['copper', 'geode', 'iron']], ['alien-lab', ['glow-sprout']], null],
  [['garden', ['tomato', 'tomato', 'carrot', 'sunflower']], ['pond', ['koi', 'catfish', 'goldfish']], ['ranch', ['chicken', 'chicken']], null, null, null],
  [['garden', ['kale']], ['pond', ['goldfish', 'goldfish']], ['ranch', ['cow', 'sheep', 'chicken', 'chicken']], ['mine', ['copper']], ['coffee-shop', ['drip-coffee']], null],
];

// [ref, x, y] in the cubicle close-up (see decor.js)
const DEMO_DECOR = [
  [['desk-basics/mug', 40, 94], ['desk-basics/photo', 168, 92], ['desk-basics/sticky', 30, 34]],
  [['garden/cactus', 30, 92], ['desk-basics/lamp', 172, 94], ['desk-basics/calendar', 168, 40], ['desk-basics/rug', 60, 128]],
  [['ranch/cowplush', 166, 94], ['pond/tank', 36, 93], ['pond/fishposter', 30, 44], ['garden/fern', 172, 129]],
  [['desk-basics/duck', 160, 94], ['mine/pickaxe', 170, 36], ['desk-basics/beanbag', 40, 129], ['desk-basics/succulent', 36, 92]],
  [['mine/crystal', 34, 92], ['garden/vase', 168, 92], ['ranch/horseshoe', 160, 30], ['ranch/haybale', 150, 129]],
];

/** A made-up check-in record for a demo teammate, so the ranking has someone in it. */
function demoCheckIn(name) {
  const r = rng('checkin' + name);
  return { days: 2 + Math.floor(r() * 40), last: null };
}

/**
 * Adds the demo teammates who aren't in the game yet (by name, so ones added in a later version
 * join existing saves too). A demo's desk is skipped if someone already has it. Demo teammates
 * who aren't in DEMO any more, or have no desk (TC is one desk per person), are taken out.
 */
export function seedDemo() {
  const names = new Set(DEMO.map((d) => d.name));
  const gone = Object.values(state.players).filter((p) => p.demo && (!names.has(p.name) || !p.deskId)).map((p) => p.id);
  gone.forEach((id) => delete state.players[id]);
  if (gone.length) { // (anyone chatting with them, or queued after them, carries on without them)
    Object.values(state.players).forEach((p) => { if (gone.includes(p.chatWith)) p.chatWith = null; if (gone.includes(p.chatBy)) p.chatBy = null; });
    Object.keys(state.offers || {}).forEach((k) => { if (gone.includes(state.offers[k].to)) delete state.offers[k]; });
    if (gone.includes(state.canBy)) state.canBy = null;
  }
  const have = new Set(Object.values(state.players).filter((p) => p.demo).map((p) => p.name));
  const taken = new Set(Object.values(state.players).map((p) => p.deskId).filter(Boolean));
  const day = today();
  DEMO.forEach((d, i) => {
    if (have.has(d.name) || taken.has(d.desk)) return; // (their desk is someone else's: they don't join)
    const r = rng('demo' + i);
    const p = newPlayer({ name: d.name, look: randomLook(r), demo: true });
    p.deskId = d.desk;
    taken.add(p.deskId);
    p.role = d.role;
    p.checkIn = demoCheckIn(d.name);
    p.firstIn = { days: Math.floor(rng('first' + d.name)() * 12), last: null };
    p.bread = 60 + Math.floor(r() * 400);
    p.decor = DEMO_DECOR[i % DEMO_DECOR.length].map(([ref, x, y]) => ({ uid: uid(), ref, x, y, placed: true }));
    p.freePicks = 0;
    p.farm.slots = DEMO_FARMS[i % DEMO_FARMS.length].map((z, si) => {
      if (!z) return { packId: SLOTS[si].packId, unlocked: false, lastDone: {}, items: [] };
      return {
        packId: z[0], unlocked: true, lastDone: {},
        items: z[1].map((itemId, cell) => ({ uid: Math.random().toString(36).slice(2, 9), itemId, cell, bornDay: day - 3, progress: 2 + Math.floor(r() * 4), credited: day - 1, harvests: 0, lastDone: {}, dead: false, weeds: false })),
      };
    });
  });
}

/** Demo teammates change status through the day so the room feels alive. */
export function demoStatus(p) {
  const hour = new Date().getHours();
  const r = rng(p.id + ':' + new Date().toDateString() + ':' + hour)();
  const pool = ['working', 'working', 'working', 'playing', 'pondering', 'food', 'coffee', 'tc', 'ad', 'chatting', 'chatting', 'coffee', 'break', 'wfh', 'secret'];
  if ((hour < 7 || hour >= LEAVE_HOUR) && !state.settings.demoAfterHours) return 'ooo'; // home for the night (unless kept late for testing)
  if (closedToday()) return 'ooo'; // TC is closed: weekend or holiday
  const s = pool[Math.floor(r * pool.length)];
  // chats last CHAT_MINUTES, then they get back to work for the rest of the hour
  return s === 'chatting' && new Date().getMinutes() >= CHAT_MINUTES ? 'working' : s;
}
/** A chat ends by itself after this many minutes, and the status goes back to Working. */
export const CHAT_MINUTES = 5;

export function statusOf(p) {
  if (heldInChat(p)) return 'chatting';
  const s = ownStatus(p);
  // a demo teammate whose hour says a full place: working instead
  if (STATION_CAP[s] && stationLine(s).over.includes(p)) return 'working';
  return s;
}

// ---- places with room for only a few. Whoever came first gets a spot; the rest wait in a queue
// and carry on meanwhile. When a spot opens, the first in the queue is asked (main.js).
export const STATION_CAP = { ad: 1, tc: 6, coffee: 3, table: 4, window: 1 };
export const COFFEE_CUPS = 2; // cups each, while someone is queued for the machine
// Worked-out statuses, queues and the solo chat, kept for half a second (save() clears it): the
// map asks for them many times per redraw.
let lineCache = null;
const cached = () => {
  const now = Date.now();
  if (!lineCache || now - lineCache.t > 500) lineCache = { t: now, lines: {}, own: new Map() };
  return lineCache;
};
/** When they started what they're doing now: who was there first. */
function statusStart(p) {
  if (p.statusOverride && p.id !== state.meId) return p.overrideAt || 0;
  if (p.demo) { // a demo teammate starts somewhere in the first 20 minutes of the hour
    const h = new Date(); h.setMinutes(0, 0, 0);
    return h.getTime() + Math.floor(rng('start:' + p.id + ':' + h.getTime())() * 20) * 6e4;
  }
  return p.statusAt || 0;
}
/**
 * The queues someone is in: p.queues = { place id: when they joined }. One person can be in
 * several at once (the window and the coffee machine, say); getting a spot at one takes them
 * out of that queue only.
 */
export const queuedAt = (p, id) => (p.queues && p.queues[id]) || null;
export function joinQueue(p, id) { if (!queuedAt(p, id)) { p.queues = { ...(p.queues || {}), [id]: Date.now() }; } }
export function leaveQueue(p, id) { if (p.queues) delete p.queues[id]; }
/** A demo teammate doing whatever their hour says (not set by you with 🎮 Control). */
const randomDemo = (p) => p.demo && !p.statusOverride;
/**
 * Who's at a place with a limit (STATION_CAP), and who's waiting for it:
 *   at = who has a spot (in spot order). People (you, and anyone you set with 🎮 Control) come
 *     first, in the order they got there; demo teammates doing what their hour says only fill
 *     spots nobody else wants, and give way when someone comes;
 *   over = demo teammates with no spot left (they just keep working at their desk);
 *   held = spots people (not those demo teammates) are in;
 *   queue = people waiting for it (p.queues: they carry on with what they're doing), in order;
 *   offer = the player a free spot is being offered to (state.offers[id]: they choose Never mind
 *     or Go); that spot is held for them meanwhile;
 *   free = spots open to someone new (not held, not offered).
 */
export function stationLine(id) {
  const c = cached();
  if (c.lines[id]) return c.lines[id];
  const want = players().filter((p) => ownStatus(p) === id)
    .sort((a, b) => (randomDemo(a) - randomDemo(b)) || statusStart(a) - statusStart(b) || (a.id < b.id ? -1 : 1));
  const cap = STATION_CAP[id] || Infinity;
  const at = want.slice(0, cap), over = want.slice(cap);
  const held = at.filter((p) => !randomDemo(p)).length;
  const queue = players().filter((p) => queuedAt(p, id) && ownStatus(p) !== id)
    .sort((a, b) => queuedAt(a, id) - queuedAt(b, id));
  const o = state.offers && state.offers[id];
  const offer = o && queue.find((p) => p.id === o.to) || null;
  return (c.lines[id] = { at, over, held, queue, offer, free: Math.max(0, cap - held - (offer ? 1 : 0)) });
}
/**
 * Where p is at a place with a limit: { id, at: spot index } if they're there, { id, wait:
 * place in its queue (0 = next) } if they're waiting for it, or null. (Someone can sit at the
 * round table while queued for the AD Workstation and the coffee machine.)
 */
export function lineOf(p, id) {
  if (!STATION_CAP[id]) return null;
  const l = stationLine(id);
  if (l.at.includes(p)) return { id, at: l.at.indexOf(p) };
  if (l.queue.includes(p)) return { id, wait: l.queue.indexOf(p) };
  return null;
}
/** chatWith value for a chat with everyone in the office at once (at the round table). */
export const EVERYONE = '*';
/** What they'd be doing on their own (a chat pauses it; see heldInChat). */
export function ownStatus(p) {
  if (p.statusOverride && p.id !== state.meId) return p.statusOverride; // (🎮 Control)
  const own = cached().own;
  if (!own.has(p.id)) own.set(p.id, p.demo ? demoStatus(p) : workdayStatus(p));
  return own.get(p.id);
}

// ---- the work day: checking in is when you start working; you leave when you say so, or at 5 PM.
export const LEAVE_HOUR = 17;
/**
 * A real player's status, with the work day applied: out of office until they check in today,
 * and out again at 5 PM unless they set a status after 5 (they're staying late). Checking in
 * after 5 counts as setting a status then, so they stay until they leave.
 */
function workdayStatus(p, now = new Date()) {
  if (closedToday(now)) return 'ooo'; // TC is closed: weekend or holiday
  if (!p.checkIn || p.checkIn.last !== calendarDay(now)) return 'ooo'; // not in yet today
  const leave = new Date(now); leave.setHours(LEAVE_HOUR, 0, 0, 0);
  if (now >= leave && (p.statusAt || 0) < leave.getTime()) return 'ooo'; // 5 PM: gone home
  return p.status;
}
/**
 * Someone came over to chat with them: they stop what they're doing until that person moves on
 * (sets another status), then go right back to it. Returns the one chatting with them, or null.
 */
export function heldInChat(p) {
  // only people in the office stop what they're doing; someone at home or away just chats online
  if (!statusById(ownStatus(p)).inRoom) return null;
  const by = p.chatBy && state.players[p.chatBy];
  if (by && by.id !== p.id && !(by.demo && !state.settings.showDemo) && ownStatus(by) === 'chatting'
    && (by.chatWith === p.id || by.chatWith === EVERYONE)) return by;
  // a demo teammate chatting on their own walked over to them (see soloChat)
  const s = soloChat();
  return s && s.to === p ? s.by : null;
}
/**
 * A demo teammate whose hour says chatting, with nobody in particular: if two or more are
 * chatting like that, they get together at the round table; if it's just one, they walk over
 * to someone in the office (not eating, not already chatting or at the round table), picked
 * for the hour. Returns { by, to } for that one, or null. That person stops what they're doing
 * to chat ("Chatting with …") and goes back to it when the chat ends (CHAT_MINUTES).
 */
export function soloChat() {
  const c = cached();
  if ('solo' in c) return c.solo;
  c.solo = null; // (while working it out: nobody's held yet)
  const alone = players().filter((p) => randomDemo(p) && ownStatus(p) === 'chatting' && !p.chatWith);
  if (alone.length === 1) {
    const by = alone[0];
    const free = players().filter((q) => q !== by && statusById(ownStatus(q)).inRoom && !['food', 'chatting', 'table'].includes(ownStatus(q)));
    const hour = new Date(); hour.setMinutes(0, 0, 0);
    if (free.length) c.solo = { by, to: free[Math.floor(rng('solo:' + by.id + ':' + hour.getTime())() * free.length)] };
  }
  return c.solo;
}
