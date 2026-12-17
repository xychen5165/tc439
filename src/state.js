// Game state. This first version keeps everything in this browser (localStorage).
// A later version swaps this file's load/save for a shared database.
import { randomLook } from './character.js';
import { rng } from './pixel.js';

const KEY = 'tc439-office-v1';
const VERSION = 2;
export const START_BREAD = 40;

// Where each status puts you in the room:
//   desk = sitting at your desk, eat = eating at your desk, station = the computer workstation,
//   table = the round table, coffee = the coffee counter, plants = watering the plants,
//   null = not in the room.
export const STATUSES = [
  { id: 'working', label: 'Working', icon: '💻', place: 'desk' },
  { id: 'food', label: 'Food break', icon: '🍜', place: 'eat' },
  { id: 'break', label: 'Break', icon: '🌤️', place: null },
  { id: 'coffee', label: 'Coffee break', icon: '☕', place: 'coffee' },
  { id: 'wfh', label: 'Working from home', icon: '🏠', place: null },
  { id: 'ooo', label: 'Out of office', icon: '🏝️', place: null },
  { id: 'tc', label: 'Resolving TC issues', icon: '🛠️', place: 'station' },
  { id: 'secret', label: 'Secret mission', icon: '🕶️', place: null },
  { id: 'bathroom', label: 'Bathroom break', icon: '🚻', place: null },
  { id: 'chatting', label: 'Chatting', icon: '💬', place: 'table' },
  { id: 'playing', label: 'Playing', icon: '🎮', place: 'desk' },
  { id: 'plants', label: 'Watering plants', icon: '🪴', place: 'plants' },
];
STATUSES.forEach((s) => { s.inRoom = !!s.place; });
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
  return { v: VERSION, meId: null, invite: null, players: {}, settings: { showDemo: true, dayOffset: 0, weather: null }, customPacks: [] };
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v === VERSION) return s;
    if (s && s.v === 1) return migrate1(s);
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
  s.v = VERSION;
  return s;
}

export function save(reason = 'change') {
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
  if (!next || next.v !== VERSION || typeof next.players !== 'object') throw new Error('That file is not a Room 439 save.');
  next.invite = state.invite;
  state = next;
  save('reset');
}

// ---- days: chores count work days only, so weekends don't kill your crops.
export function workday(ts = Date.now()) {
  const d = new Date(ts);
  const days = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2024, 0, 1)) / 864e5);
  const weeks = Math.floor(days / 7), rem = days - weeks * 7; // 2024-01-01 was a Monday
  return weeks * 5 + Math.min(rem, 5);
}
export const today = () => workday() + (state.settings.dayOffset || 0);

// ---- seasons: crops are planted by the real-world season (northern hemisphere).
export const SEASONS = [
  { id: 'spring', name: 'Spring', icon: '🌱' }, { id: 'summer', name: 'Summer', icon: '☀️' },
  { id: 'fall', name: 'Fall', icon: '🍂' }, { id: 'winter', name: 'Winter', icon: '❄️' },
];
export function currentSeason(date = new Date()) {
  const m = date.getMonth(); // 0 = January
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  if (m >= 8 && m <= 10) return 'fall';
  return 'winter';
}

export const me = () => state.players[state.meId] || null;
export const players = () => Object.values(state.players).filter((p) => !p.demo || state.settings.showDemo);

export function newPlayer({ name, look, demo = false }) {
  const id = (demo ? 'demo-' : 'p-') + Math.random().toString(36).slice(2, 10);
  const p = {
    id, name, look, demo, deskId: null,
    decor: { desk1: 'desk-basics/mug', desk2: null, wall: 'desk-basics/sticky', floor: null },
    ownedDecor: [], status: 'working', statusAt: Date.now(), bread: START_BREAD, spells: {},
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
  { name: 'Ashley', desk: 'ashley' },
  { name: 'Parker', desk: 'parker' },
  { name: 'Pixel Pat', desk: 'top2' },
  { name: 'Byte Bea', desk: 'bot1' },
  { name: 'Cache Kai', desk: 'bot3' },
];
// One entry per land: null = still locked, otherwise [packId, item ids].
const DEMO_FARMS = [
  [['garden', ['carrot', 'tomato', 'sunflower', 'carrot', 'tomato']], ['pond', ['goldfish', 'koi']], null, null, null, null],
  [['garden', ['garlic', 'kale']], ['pond', []], ['ranch', ['chicken', 'sheep', 'cow']], ['mine', ['copper', 'iron']], null, null],
  [['garden', ['pumpkin', 'sunflower', 'carrot']], ['pond', ['goldfish']], ['ranch', ['chicken']], ['mine', ['copper', 'geode', 'iron']], ['alien-lab', ['glow-sprout']], null],
  [['garden', ['tomato', 'tomato', 'carrot', 'sunflower']], ['pond', ['koi', 'catfish', 'goldfish']], ['ranch', ['chicken', 'chicken']], null, null, null],
  [['garden', ['kale']], ['pond', ['goldfish', 'goldfish']], ['ranch', ['cow', 'sheep', 'chicken', 'chicken']], ['mine', ['copper']], ['coffee-shop', ['drip-coffee']], null],
];

export function seedDemo() {
  if (Object.values(state.players).some((p) => p.demo)) return;
  const day = today();
  DEMO.forEach((d, i) => {
    const r = rng('demo' + i);
    const p = newPlayer({ name: d.name, look: randomLook(r), demo: true });
    p.deskId = d.desk;
    p.bread = 60 + Math.floor(r() * 400);
    p.decor = { desk1: ['desk-basics/mug', 'garden/cactus', 'ranch/cowplush', 'desk-basics/duck', 'mine/crystal'][i], desk2: ['desk-basics/photo', 'desk-basics/lamp', 'pond/tank', null, 'garden/vase'][i], wall: ['desk-basics/sticky', 'desk-basics/poster', 'pond/fishposter', 'mine/pickaxe', 'ranch/horseshoe'][i], floor: [null, 'desk-basics/rug', 'garden/fern', 'desk-basics/beanbag', 'ranch/haybale'][i] };
    p.farm.slots = DEMO_FARMS[i].map((z, si) => {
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
  const pool = ['working', 'working', 'working', 'playing', 'food', 'coffee', 'tc', 'chatting', 'chatting', 'plants', 'break', 'wfh', 'secret'];
  if (hour < 7 || hour >= 18) return 'ooo';
  return pool[Math.floor(r * pool.length)];
}

export function statusOf(p) {
  return p.demo ? demoStatus(p) : p.status;
}
