import Phaser from 'phaser';
import './style.css';
import OfficeScene from './scenes/OfficeScene.js';
import FarmScene from './scenes/FarmScene.js';
import { state, save, me, players, newPlayer, seedDemo, STATUSES, STATUS_GROUPS, statusOf, statusById, onChange, resetAll, replaceState, today, SLOTS, SEASONS, currentSeason, checkIn, checkInDays, ownStatus, CHAT_MINUTES, closedToday, heldInChat, soloChat, queuedAt, joinQueue, leaveQueue, EVERYONE, LEAVE_HOUR, waterPlant, wateredToday, plantHistory, waterCounts, canHolder, grabCan, returnCan, resetTodayWatering, plantHealth, replant, REPLANT_COST, firstInDays, firstInToday, deskOwner, lineOf, stationLine, STATION_CAP, COFFEE_CUPS } from './state.js';
import { confetti } from './ui/confetti.js';
import { openCoffee } from './ui/coffee.js';
import { loadPacks, allPacks, getPack, getItemDef, validatePack } from './packs.js';
import { renderHead } from './character.js';
import { spriteCanvas } from './pixel.js';
import { deskById, plantById, drawBigClock } from './room.js';
import { bus, layoutLabels } from './bus.js';
import { settleAll, choresFor, isReady, target, plant, unlockSlot, chooseWildcard, clearWildcard, wildcardPacks, doChore, doAllChores, harvest, removeItem, castSpell, SPELLS, inSeason, firstFreeCell, dueFor, harvestBonus, sellPrice, usable, startBread, startSandbox, stopSandbox, canStealFrom, stealItem } from './farm.js';
import { TOOL_STRIP_H } from './farmArt.js';
import { checkInvite, invitesEnabled, inviteStillValid } from './invites.js';
import { watchWeather, weatherNow, KIND_LABEL, OFFICE_WEATHER } from './weather.js';
import { meetingNow, meetingKind, MEETING } from './meeting.js';
import { callFaces, doorShut } from './scenes/OfficeScene.js';
import { $, el, toast, showScreen, openPop, closePop, openModal, closeModal, canvasFrom, shieldFromGame, confirmBox } from './ui/dom.js';
import { openWardrobe } from './ui/wardrobe.js';
import { openCubicle, drawCubicleSnapshot } from './ui/cubicle.js';
import { openWhiteboard } from './ui/whiteboard.js';
import { startScenery } from './ui/scenery.js';

/** The date of the next Tuesday meeting (today, if it hasn't started yet). */
function nextTuesday(now = new Date()) {
  const d = new Date(now);
  const past = now.getHours() * 60 + now.getMinutes() >= MEETING.start + MEETING.minutes;
  let add = (MEETING.day - d.getDay() + 7) % 7;
  if (add === 0 && past) add = 7;
  d.setDate(d.getDate() + add);
  return d;
}

startScenery();

const REPO_DOCS = 'https://github.com/xychen5165/tc439/blob/main/docs/PACKS.md';

loadPacks(state.customPacks);
seedDemo();
// older saves: one queue per person (p.waitingFor) becomes p.queues; "Not yet" snoozes are dropped
Object.values(state.players).forEach((p) => {
  if (p.waitingFor && !p.waitingFor.snooze) p.queues = { ...(p.queues || {}), [p.waitingFor.id]: p.waitingFor.at };
  delete p.waitingFor;
});
settleAll();
save('boot');
watchWeather(OFFICE_WEATHER);

let game = null;
let view = 'office';
let visiting = null; // whose farm is open
let openSlot = null; // which land is open up close (null = the farm space)
let placing = null; // { slotIdx, item } while choosing where to plant (see startPlacing)
let peopleOpen = false; // the panel beside the game: the friends list or the check-in ranking
let listMode = 'friends'; // what it shows: 'friends', or a ranking: 'checkins', 'first' (first one in) or 'water' (plant care)
let lastRank = 'checkins'; // the ranking tab you looked at last

// ------------------------------------------------------------------ flow
function start() {
  // No codes set up yet: skip the invite screen.
  if (invitesEnabled() && !inviteStillValid(state.invite)) { goInvite(); return; }
  const p = me();
  const lockedName = state.invite && state.invite.name;
  if (p && lockedName && p.name !== lockedName) { p.name = lockedName; save('name'); }
  if (!p) {
    showScreen('screen-wardrobe');
    openWardrobe(null, '', ({ look, name, role }) => {
      const np = newPlayer({ name: lockedName || name, look, bread: startBread() });
      np.role = role;
      np.inviteHash = (state.invite && state.invite.hash) || null;
      state.meId = np.id;
      save('join');
      goCubicle(true);
    }, lockedName);
  } else if (!p.deskId) goCubicle(true);
  else goMain();
}

function goInvite() {
  showScreen('screen-invite');
  $('#i-tryout').hidden = invitesEnabled();
  $('#i-error').textContent = '';
  $('#i-code').focus();
  $('#i-form').onsubmit = async (e) => {
    e.preventDefault();
    $('#i-error').textContent = '';
    let inv;
    try { inv = await checkInvite($('#i-code').value); }
    catch (err) { $('#i-error').textContent = 'Codes can only be checked on a secure (https) page.'; return; }
    if (!inv) { $('#i-error').textContent = "That code doesn't match. Check for typos, or ask for a new one."; return; }
    state.invite = inv;
    // whose character is this? Someone who already joined with this code, or the one who was trying it out
    const known = Object.values(state.players).find((p) => !p.demo && p.inviteHash === inv.hash);
    const current = me();
    if (known) state.meId = known.id;
    else if (current && !current.inviteHash) { current.inviteHash = inv.hash; current.name = inv.name; }
    else state.meId = null;
    $('#i-code').value = '';
    save('invite');
    start();
  };
  $('#i-tryout-btn').onclick = () => { state.invite = { name: null, hash: null, tryout: true }; save('invite'); start(); };
}

// The 1 · Character → 2 · Cubicle → 3 · Office steps are the first-time setup only. Later,
// "Change my look" and "Decorate my cubicle" open on their own, with a way back to the office.
function goCubicle(firstTime) {
  showScreen('screen-cubicle');
  $('#c-steps').hidden = !firstTime;
  $('#c-back').hidden = !firstTime; // during setup: back to the wardrobe
  $('#c-cancel').hidden = firstTime; // later: Cancel (throws away the changes), Undo, Save
  $('#c-back').onclick = () => goWardrobe();
  $('#c-done').textContent = firstTime ? 'Enter Room 439 →' : '💾 Save';
  openCubicle(me(), () => goMain());
}

function goWardrobe() {
  const p = me();
  const later = !!p.deskId; // already set up: just changing their look
  showScreen('screen-wardrobe');
  openWardrobe(p.look, p.name, ({ look, name, role }) => { p.look = look; p.name = name; p.role = role; save('look'); later ? goMain() : goCubicle(true); },
    state.invite && state.invite.name, later ? () => goMain() : null, p.role);
}

function goMain() {
  showScreen('screen-main');
  if (!game) {
    game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game',
      width: 480,
      height: 288,
      pixelArt: true,
      transparent: true, // the city view behind the page shows around the room
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [OfficeScene, FarmScene],
    });
    game.scale.on('resize', () => setTimeout(() => { layoutLabels(); positionFarmTools(); }, 20));
    // the stage can change size without the window changing (the top bar wrapping, say):
    // refit the game then, so nothing is cut off at the top or bottom. While another screen
    // is showing the stage is hidden (0 x 0): don't shrink the game to nothing then.
    new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      if (r.width > 0 && r.height > 0) { game.scale.refresh(); setTimeout(() => { layoutLabels(); positionFarmTools(); }, 20); }
    }).observe($('#game'));
  } else {
    // back from the wardrobe or the cubicle: refit once the office is showing again
    requestAnimationFrame(() => { game.scale.refresh(); layoutLabels(); positionFarmTools(); });
  }
  setView(view, visiting, openSlot);
  dailyCheckIn();
  renderShell();
}

/** The first time you open the game on a day, you're checked in (it counts toward the check-in ranking). */
// A one-time reset of today's watering, for testing (bump the number to do it again on the next load).
const WATER_RESET = 3;
if ((state.settings.waterReset || 0) < WATER_RESET) {
  // 3: plants died when days were skipped for testing (waterings used the real date), so bring
  // them back, freshly watered as of today's game day
  if ((state.settings.waterReset || 0) < 3) Object.values(state.plants || {}).forEach((rec) => { delete rec.dead; rec.since = Date.now(); rec.sinceDay = today(); });
  resetTodayWatering(); state.settings.waterReset = WATER_RESET; save('water');
}

function dailyCheckIn() {
  const p = me();
  if (!p) return;
  const res = checkIn(p);
  if (!res) {
    // TC is closed today: say so once
    const closed = closedToday();
    if (closed && state.settings.closedNote !== new Date().toDateString()) {
      state.settings.closedNote = new Date().toDateString();
      save('closed');
      toast(`🔒 TC is closed today (${closed === 'Weekend' ? 'it\'s the weekend' : closed}). Nobody's in, and nothing grows or dries out until the next work day.`, 6000);
    }
    return;
  }
  const { first } = res;
  save('checkin');
  const at = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  toast(`✅ You've checked in today · ${at}`, 4000);
  if (first) celebrateFirst(p);
}

/** The first one in today: confetti! */
function celebrateFirst(p) {
  confetti();
  const n = firstInDays(p);
  toast(`🥇 You're the first one in today!${n > 1 ? ` That's ${n} times now.` : ''}`, 5000);
}

/** v: 'office' or 'farm'. For the farm: whose (ownerId) and which land (slotIdx, null = farm space). */
function setView(v, ownerId = null, slotIdx = null) {
  view = v;
  visiting = v === 'farm' ? ownerId || state.meId : null;
  openSlot = v === 'farm' ? slotIdx : null;
  if (placing && placing.slotIdx !== openSlot) stopPlacing(); // left the land: stop choosing a spot
  document.body.classList.toggle('view-office', v === 'office');
  document.body.classList.toggle('view-farm', v === 'farm');
  closePop();
  if (!game) return;
  const run = () => {
    if (v === 'office') { game.scene.stop('farm'); game.scene.start('office'); }
    else { game.scene.stop('office'); game.scene.stop('farm'); game.scene.start('farm', { ownerId: visiting, slotIdx: openSlot }); }
    setTimeout(positionFarmTools, 30);
  };
  if (game.isBooted) run(); else game.events.once('ready', run);
  renderShell();
}

// ------------------------------------------------------------------ shell
function renderShell() {
  const p = me();
  if (!p) return;
  // the quick switch between the office and your farm
  const onMyFarm = view === 'farm' && visiting === p.id;
  $('#quick-farm').textContent = onMyFarm ? '🏢 Office' : '🌱 My farm';
  $('#quick-farm').title = onMyFarm ? 'Back to the office' : 'Go to your farm';
  const sandbox = state.settings.sandbox && state.settings.sandbox.owner === p.id;
  $('#my-coins').textContent = sandbox ? '🍞 ∞' : `🍞 ${p.bread}`;
  $('#my-coins').title = sandbox ? 'Sandbox: unlimited bread (turn it off in Settings → Testing)' : 'Your bread';
  $('#players').hidden = !peopleOpen;
  $('#main-body').classList.toggle('people-open', peopleOpen);
  $('#toggle-people').setAttribute('aria-pressed', String(peopleOpen && listMode === 'friends'));
  $('#toggle-ranking').setAttribute('aria-pressed', String(peopleOpen && listMode !== 'friends'));
  const prof = $('#profile');
  prof.innerHTML = '';
  prof.append(renderHead(p.look, 3));

  // farm buttons in the action bar (whole farm)
  const fa = $('#farm-actions');
  fa.innerHTML = '';
  if (view === 'farm' && visiting === p.id) {
    // (no "do all chores" button: care is done on each land, with its own buttons)
    const sp = el('button', { class: 'btn' }, `✨ Spells (${Object.values(p.spells).reduce((a, b) => a + b, 0)})`);
    sp.onclick = () => openSpellbook();
    fa.append(sp);
  }

  // viewing banner when on someone else's farm
  const vb = $('#viewing');
  if (view === 'farm' && visiting !== p.id) {
    const o = state.players[visiting];
    vb.hidden = false;
    vb.innerHTML = '';
    const back = el('button', { class: 'btn small' }, '← My farm');
    back.onclick = () => setView('farm', p.id);
    const office = el('button', { class: 'btn small' }, '🏢 Office');
    office.onclick = () => setView('office');
    const canSteal = o && canStealFrom(p, o);
    vb.append(el('span', {}, `Visiting ${o ? o.name : '?'}'s farm. ${canSteal ? 'Click something ready to harvest to steal it (one per person a week) 🕵️, or cast a spell 😈' : 'You already took something from them this week. Spells still work 😈'}`), back, office);
    vb.classList.toggle('low', openSlot !== null); // on a land the toolbar is up top, so this goes to the bottom
  } else vb.hidden = true;

  renderFarmTools();
  renderPlayers();
  renderStatusButton();
  renderLog();
}

/**
 * The toolbar across the top of a land: buy seeds, one button per kind of care the land needs
 * (💧 Water, Add compost · 5 🍞, ...), spells, how it works, and back to the farm space.
 */
function renderFarmTools() {
  const box = $('#farm-tools');
  const p = me();
  const onLand = view === 'farm' && openSlot !== null;
  box.hidden = !onLand;
  box.innerHTML = '';
  if (!onLand) return;
  const mine = visiting === p.id;
  const owner = state.players[visiting];
  const tool = (icon, label, onclick, { badge = 0, title = label, off = false, primary = false } = {}) => {
    const b = el('button', { class: 'tool' + (primary ? ' primary' : ''), title, 'aria-label': title }, icon, el('span', {}, label), badge ? el('span', { class: 'badge' }, String(badge)) : null);
    b.onclick = onclick;
    b.disabled = off;
    box.append(b);
  };
  tool('⬅️', 'Back', () => setView('farm', visiting, null), { title: 'Back to the farm space' });
  const slot = owner && owner.farm.slots[openSlot];
  const pack = slot && usable(slot) && getPack(slot.packId);
  if (mine && pack) {
    tool('🛒', pack.layout === 'plots' ? 'Seeds' : 'Shop', () => openCatalog(openSlot, null), { title: pack.catalogName || `${pack.name} catalog` });
    // "Water all", "Compost all · 12 🍞"...: each kind of care for everything that needs it
    // (single plants are cared for from their own card)
    const closed = closedToday();
    Object.entries(pack.chores).forEach(([cid, c]) => {
      const due = dueFor(slot, cid);
      const total = c.cost ? (c.scope === 'zone' ? c.cost : c.cost * due) : 0; // the price for all of them
      const label = `${c.label} all${total ? ` · ${total} 🍞` : ''}`;
      const what = c.optional ? `makes a plant sell for ${c.bonus}% more for ${c.every} work days` : c.every === 1 ? 'every work day' : `every ${c.every} work days`;
      const title = closed ? `TC is closed today (${closed}): nothing needs care.`
        : `${c.label} ${c.scope === 'zone' ? 'the whole land' : 'every plant that can use it'} (${what}${c.cost ? `; ${c.cost} bread each` : ''}). ${due ? `${due} can use it now.` : 'Nothing needs it right now.'}`;
      tool(iconCanvas(c.icon, 18), label, () => careDone(c, doAllChores(p, openSlot, cid)), { badge: c.optional || c.scope === 'zone' ? 0 : due, title, off: !due || !!closed, primary: !!due && !closed });
    });
    tool('✨', 'Spells', () => openSpellbook(), { badge: Object.values(p.spells).reduce((a, b) => a + b, 0) });
  } else tool('✨', 'Spells', () => openSpellbook());
  tool('❓', 'How it works', () => farmHelp(pack));
  const title = slot ? (SLOTS[openSlot].packId ? SLOTS[openSlot].name : (pack ? pack.name : 'land')) : 'land';
  box.append(el('span', { class: 'tb-title' }, `${owner ? (mine ? 'Your' : `${owner.name}'s`) : ''} ${title.toLowerCase()}`));
  positionFarmTools();
}

/** After one of the care buttons: say what happened. */
function careDone(c, r) {
  if (r.closed) { toast(`TC is closed today (${r.closed}). Nothing grows or dries out, so there's nothing to do.`); return; }
  if (r.n) {
    const plants = `${r.n} plant${r.n === 1 ? '' : 's'}`;
    const what = c.optional ? `${c.label}: ${plants} will sell for ${c.bonus}% more for ${c.every} work days`
      : c.scope === 'zone' ? `${c.label} done for the whole land` : `${c.label}: ${plants}`;
    toast(`✅ ${what}${r.spent ? ` (−${r.spent} 🍞)` : ''}.`, 3500);
    if (r.grew.length) toast(`🌱 Grew a day: ${[...new Set(r.grew)].join(', ')}.`, 4500);
    bus.emit('farm:cared', r.uids);
    r.spells.forEach((s) => toast(`✨ Found a spell: ${SPELLS[s].name} ${SPELLS[s].icon}`, 4000));
  } else if (r.skipped.length) toast(`You need ${c.cost} 🍞 for that.`);
  else toast('Nothing needs that right now.');
}

/** ❓ How it works: farming explained in plain words. */
function farmHelp(pack) {
  const care = pack ? Object.values(pack.chores).map((c) => el('li', {}, c.optional
    ? `${c.label} (optional${c.cost ? `, ${c.cost} 🍞 per plant` : ''}): for ${c.every} work days, that plant sells for ${c.bonus}% more. Things grow fine without it.`
    : `${c.label}: ${c.scope === 'zone' ? 'once for the whole land' : 'for each thing'}, ${c.every === 1 ? 'every work day' : `every ${c.every} work days`}${c.cost ? `, costs ${c.cost} 🍞` : ''}. Skip it ${c.dieAfter} work days and things die.`)) : [];
  openModal(
    el('h3', {}, '❓ How farming works'),
    el('ol', { class: 'help-list' },
      el('li', {}, el('b', {}, 'Buy and plant. '), 'Open 🛒 Seeds, pick something that grows this season, then click a glowing empty spot.'),
      el('li', {}, el('b', {}, 'Take care of it. '), 'Click a plant to water it, or use Water all at the top. Newly planted things need watering right away. A bubble over a plant shows what it needs.'),
      el('li', {}, el('b', {}, 'It grows one day for each work day it was cared for. '), 'Skip the care and it stops growing; skip it too long and it dies. TC is closed on weekends and holidays, so nothing grows or dries out then.'),
      el('li', {}, el('b', {}, 'Harvest. '), 'When it\'s ready (a bubble with the crop), click it to sell it for bread. Some things, like tomatoes, keep giving. Want more bread? Compost a plant first: for a few days it sells for more.'),
      el('li', {}, el('b', {}, 'Steal and protect. '), 'On a friend\'s farm you can take one thing that\'s ready to harvest, once per person each week. A 🛡️ Shield (a spell you can find while caring for your farm) blocks the next theft or spell.'),
    ),
    ...(care.length ? [el('p', {}, el('b', {}, 'On this land:')), el('ul', { class: 'help-list' }, ...care)] : []),
  );
}

function positionFarmTools() {
  const box = $('#farm-tools');
  const canvas = document.querySelector('#game canvas');
  if (!box || !canvas || box.hidden) return;
  const cr = canvas.getBoundingClientRect(), sr = document.querySelector('.stage').getBoundingClientRect();
  const s = cr.width / 480;
  // over the wooden strip across the top of the land (TOOL_STRIP_H room pixels tall)
  Object.assign(box.style, { left: `${cr.left - sr.left}px`, top: `${cr.top - sr.top}px`, width: `${cr.width}px`, height: `${(TOOL_STRIP_H - 3) * s}px` });
  box.style.setProperty('--tb-scale', String(Math.max(0.7, Math.min(1.2, s / 2))));
}

function renderPlayers() {
  const p = me();
  // the rankings, one tab each: check-ins, first one in, and who waters the plants the most
  const watered = listMode === 'water' ? waterCounts() : {};
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const RANKS = {
    checkins: { tab: '🏆 Check-ins', title: '🏆 Check-ins · days checked in', score: checkInDays, show: (n) => plural(n, 'day') },
    first: { tab: '🥇 First in', title: '🥇 First in · days you were the first one in', score: firstInDays, show: (n) => `${n} 🥇` },
    water: { tab: '💧 Plant care', title: '💧 Plant care · waterings this past week', score: (o) => watered[o.id] || 0, show: (n) => `${n} 💧` },
  };
  const rank = RANKS[listMode] || null;
  $('#list-title').textContent = rank ? rank.title : view === 'farm' ? 'Visit a farm' : "Who's here";
  const tabs = $('#rank-tabs');
  tabs.hidden = !rank;
  tabs.innerHTML = '';
  Object.entries(RANKS).forEach(([mode, r]) => {
    const b = el('button', { class: 'btn small', 'aria-pressed': String(listMode === mode) }, r.tab);
    b.onclick = () => setPeople(true, mode);
    tabs.append(b);
  });
  const ol = $('#player-list');
  ol.innerHTML = '';
  ol.classList.toggle('ranked', !!rank);
  // friends: alphabetical. Rankings: the most first (ties by name). Bread is private.
  const byName = (a, b) => a.name.localeCompare(b.name);
  const list = players().sort(rank ? (a, b) => rank.score(b) - rank.score(a) || byName(a, b) : byName);
  list.forEach((o, i) => {
    const st = statusById(statusOf(o));
    const desk = o.deskId && deskById(o.deskId);
    const n = rank ? rank.score(o) : 0;
    const li = el('li', { class: o.id === p.id ? 'me' : '', title: view === 'farm' ? `Visit ${o.name}'s farm` : `${o.name}: ${st.label}` },
      // the top three (with a score) get gold, silver and bronze medals; the rest, their place
      ...(rank ? [el('span', { class: 'rank' }, i < 3 && n ? ['🥇', '🥈', '🥉'][i] : String(i + 1))] : []),
      renderHead(o.look, 2),
      el('span', { class: 'who' }, el('b', {}, o.name + (o.id === p.id ? ' (you)' : '')), el('small', {}, statusLine(o))),
      el('span', { class: 'worth' }, rank ? rank.show(n) : o.id === p.id ? `${o.bread} 🍞` : ''), // only your own bread shows
    );
    li.onclick = () => {
      if (view === 'farm') setView('farm', o.id);
      else personCard(o.id, li.getBoundingClientRect().left - 300, li.getBoundingClientRect().top);
    };
    if (desk && view === 'office') li.querySelector('small').title = desk.label;
    ol.append(li);
  });
}

function renderStatusButton() {
  $('#set-status').textContent = `${statusLine(me())} · Set status ▾`;
}

/**
 * The status picker: categories across the top, "All" shows every status. whoId: whose status
 * (yours, or, for testing, anyone else's: 🎮 Control on their card).
 */
function openStatusPicker(group = 'all', whoId = state.meId) {
  const p = state.players[whoId];
  if (!p) return;
  const mine = p.id === state.meId;
  const tabs = el('nav', { class: 'tabs' });
  [{ id: 'all', label: 'All' }, ...STATUS_GROUPS].forEach((g) => {
    const b = el('button', { class: 'btn small', 'aria-pressed': String(group === g.id) }, g.label);
    b.onclick = () => openStatusPicker(g.id, whoId);
    tabs.append(b);
  });
  const ids = group === 'all' ? STATUSES.map((s) => s.id) : STATUS_GROUPS.find((g) => g.id === group).ids;
  const grid = el('div', { class: 'status-grid' });
  ids.map(statusById).forEach((s) => {
    const b = el('button', { class: 'status-opt', 'aria-pressed': String(statusOf(p) === s.id) }, el('span', { class: 'ico' }, s.icon), el('span', {}, s.label), el('small', {}, s.inRoom ? 'In the office' : 'Not in the room'));
    b.onclick = () => {
      if (s.id === 'chatting') { openChatPicker(whoId); return; } // (pick who with first)
      closeModal();
      setStatusFor(p, s.id, mine ? (s.inRoom ? `You're now: ${s.label}` : `${s.label}. Your desk will look empty until you're back.`) : `🎮 ${p.name}: ${s.icon} ${s.label}`);
    };
    grid.append(b);
  });
  const own = el('button', { class: 'btn small' }, '🔄 Back to their own schedule');
  own.onclick = () => { delete p.statusOverride; delete p.queues; save('status'); closeModal(); toast(`🔄 ${p.name} is back to their own schedule.`); };
  openModal(el('h3', {}, mine ? 'Set your status' : `🎮 ${p.name}'s status (testing)`), tabs, grid,
    ...(!mine && p.statusOverride ? [el('div', { class: 'row' }, own)] : []));
}

const inOffice = (o) => statusById(ownStatus(o)).inRoom;

/**
 * Set someone's status: yours, or (testing, 🎮 Control) anyone else's. A place with a limit
 * that's full: they join its queue instead and carry on.
 */
function setStatusFor(p, id, msg) {
  if (STATION_CAP[id] && ownStatus(p) !== id) {
    const l = stationLine(id);
    if (!l.free || l.queue.some((q) => q.id !== p.id)) {
      if (!queuedAt(p, id)) { joinQueue(p, id); save('queue'); }
      const pos = lineOf(p, id);
      const text = `${PLACE_NAME[id]} is full. ${p.id === state.meId ? "You're" : `${p.name} is`} #${pos ? pos.wait + 1 : 1} in the queue.`;
      if (p.id === state.meId) centerNote(`⏳ ${text}`); else toast(`⏳ ${text}`, 4500);
      return;
    }
  }
  moveTo(p, id);
  if (msg) toast(msg);
}
/** Set p's status (no checks): yours, or (testing) someone else's. */
function moveTo(p, id) {
  if (p.id === state.meId) { p.status = id; p.statusAt = Date.now(); } else { p.statusOverride = id; p.overrideAt = Date.now(); }
  p.chatWith = null; p.chatBy = null;
  p.coffeeCups = 0;
  leaveQueue(p, id); // (only that place's queue: others they're in stay)
  if (state.offers && state.offers[id] && state.offers[id].to === p.id) delete state.offers[id];
  if (p.deskId && state.doors) delete state.doors[p.deskId]; // their door follows their status again
  // leaving the office with the watering can puts it back
  if (!statusById(id).inRoom && canHolder() && canHolder().id === p.id) returnCan();
  save('status');
}
// The places with a limit (STATION_CAP in state.js). go = the button on its card.
const PLACES = {
  ad: { name: 'AD Workstation', icon: '🖱️', go: 'Work here' },
  tc: { name: 'Computer workstation', icon: '🖥️', go: 'Work here' },
  coffee: { name: 'Coffee machine', icon: '☕', go: 'Get coffee' },
  table: { name: 'Round table', icon: '🪑', go: 'Sit here' },
  window: { name: 'Window', icon: '🪟', go: 'Philosophize' },
};
const PLACE_NAME = Object.fromEntries(Object.entries(PLACES).map(([id, pl]) => [id, `The ${id === 'ad' ? pl.name : pl.name.toLowerCase()}`]));

/** A notice in the middle of the screen for a few seconds. */
function centerNote(text) {
  document.querySelectorAll('.center-note:not(.ask)').forEach((n) => n.remove()); // (not the Go box)
  const n = el('div', { class: 'center-note', role: 'status' }, text);
  document.body.append(n);
  setTimeout(() => n.classList.add('out'), 3500);
  setTimeout(() => n.remove(), 4000);
}
const setMyStatus = (id, msg) => setStatusFor(me(), id, msg);

/** p (you, or someone you control) starts chatting with someone (a player id), or with everyone (EVERYONE). */
function chatWith(id, p = me()) {
  const o = id && id !== EVERYONE && state.players[id];
  if (p.id === state.meId) { p.status = 'chatting'; p.statusAt = Date.now(); } else { p.statusOverride = 'chatting'; p.overrideAt = Date.now(); }
  p.chatWith = id; p.chatBy = null;
  // they stop to talk until p sets a new status (anyone away chats online and carries on)
  if (o) o.chatBy = p.id;
  if (id === EVERYONE) players().forEach((x) => { if (x.id !== p.id) x.chatBy = p.id; });
  save('status'); closeModal(); closePop();
  const who = p.id === state.meId ? '' : `🎮 ${p.name}: `;
  toast(who + (id === EVERYONE ? '💬 Chatting with everyone'
    : !inOffice(o) ? `💬 Chatting with ${o.name} (online)`
    : `💬 Chatting with ${o.name}`));
}

/** Chatting: who with? Anyone in the game (in the office or not), or everyone at once. whoId: who's chatting. */
function openChatPicker(whoId = state.meId) {
  const p = state.players[whoId];
  const mine = p.id === state.meId;
  const others = players().filter((o) => o.id !== p.id).sort((a, b) => a.name.localeCompare(b.name));
  const grid = el('div', { class: 'status-grid' });
  const all = el('button', { class: 'status-opt', 'aria-pressed': String(statusOf(p) === 'chatting' && p.chatWith === EVERYONE) },
    el('span', { class: 'ico' }, '👥'), el('span', {}, 'Everyone'), el('small', {}, 'At the round table'));
  all.onclick = () => chatWith(EVERYONE, p);
  grid.append(all);
  others.forEach((o) => {
    const st = statusById(ownStatus(o));
    const b = el('button', { class: 'status-opt chat-opt', 'aria-pressed': String(statusOf(p) === 'chatting' && p.chatWith === o.id) },
      renderHead(o.look, 2), el('span', {}, o.name + (o.id === state.meId ? ' (you)' : '')), el('small', {}, `${st.icon} ${st.label}${st.inRoom ? '' : ' · chat online'}`));
    b.onclick = () => chatWith(o.id, p);
    grid.append(b);
  });
  const back = el('button', { class: 'btn small' }, '← Back');
  back.onclick = () => openStatusPicker('all', whoId);
  openModal(el('h3', {}, mine ? '💬 Who do you want to chat with?' : `💬 Who should ${p.name} chat with?`),
    el('p', { class: 'hint' }, 'Someone in the office: walk over and they stop to talk. Someone away: chat online from the desk.'),
    grid, el('div', { class: 'row' }, back));
}

function renderLog() {
  const p = me();
  const box = $('#farm-log');
  box.innerHTML = '';
  if (view !== 'farm' || visiting !== p.id) return;
  box.append(el('h4', {}, '📰 Farm news'));
  if (!p.farm.log.length) box.append(el('p', {}, 'Nothing yet. Keep your farm watered!'));
  p.farm.log.slice(0, 8).forEach((l) => box.append(el('p', {}, l.text)));
}

const WATERING_MS = 1000;

/** The watering can under the small window: pick it up, or put it back. */
function canClick() {
  const p = me();
  const h = canHolder();
  if (h && h.id === p.id) { returnCan(); save('can'); toast('🪣 You put the watering can back under the window.'); return; }
  if (!grabCan(p)) { toast(`🪣 ${h.name} has the watering can right now.`); return; }
  save('can');
  toast('🪣 You picked up the watering can. Click a plant to water it, then click here again to put the can back.', 4500);
}

/** A plant: water it (once a day, by anyone), and who watered it in the past week. */
function plantCard(id) {
  const pl = plantById(id);
  if (!pl) return;
  const p = me();
  const today = wateredToday(id);
  const when = (ts) => new Date(ts).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const holder = canHolder();
  const haveCan = holder && holder.id === p.id;
  const water = el('button', { class: 'btn primary' }, haveCan ? '💧 Water it' : '🪣 Grab the watering can first');
  const h = plantHealth(id);
  const dead = h.stage === 'dead';
  const daysTxt = (n) => `${n} work day${n === 1 ? '' : 's'}`;
  const healthTxt = {
    ok: `😊 Healthy. It dies after ${daysTxt(h.care.dies)} without water.`,
    thirsty: `🥵 Thirsty: no water for ${daysTxt(h.dry)}. It dies after ${daysTxt(h.care.dies)}.`,
    wilting: `🥀 Wilting! No water for ${daysTxt(h.dry)}: water it soon, it dies after ${daysTxt(h.care.dies)}.`,
    dead: `💀 Dead. Nobody watered it for ${daysTxt(h.care.dies)}.`,
  }[h.stage];
  const closed = closedToday();
  const pouring = p.watering && Date.now() < (p.watering.done ?? p.watering.until);
  const away = !inOffice(p);
  // the button says why you can't water
  if (closed) water.textContent = `🔒 TC is closed today (${closed})`;
  else if (away) water.textContent = "🚪 You're not in the office";
  else if (pouring) water.textContent = '💧 Still watering…';
  water.disabled = !!closed || away || dead || !!today || !haveCan || pouring;
  // still pouring on another plant: this card updates itself when that's done
  if (pouring) setTimeout(() => { if (water.isConnected && !$('#modal').hidden) plantCard(id); }, (p.watering.done ?? p.watering.until) - Date.now() + 50);
  const replantBtn = el('button', { class: 'btn primary' }, `🌱 Buy a new one (${REPLANT_COST} 🍞)`);
  replantBtn.onclick = () => {
    if (!replant(id, p)) { toast(`You need ${REPLANT_COST} 🍞 to buy a new ${pl.name.toLowerCase()}.`); return; }
    save('replant'); closeModal();
    toast(`🌱 A fresh ${pl.name.toLowerCase()}! Don't forget to water it.`);
  };
  water.onclick = () => {
    const ms = WATERING_MS;
    p.watering = { plant: id, done: Date.now() + ms, until: Date.now() + ms + 1500 };
    save('watering');
    closeModal();
    bus.emit('plant:watering', { id, ms });
    toast(`💧 Watering the ${pl.name.toLowerCase()}…`, ms);
    setTimeout(() => {
      waterPlant(id, p);
      save('water');
      toast(`🌱 The ${pl.name.toLowerCase()} is watered. Thank you! (Put the can back under the window when you're done.)`, 4000);
    }, ms);
  };
  const putBack = el('button', { class: 'btn' }, '🪣 Put the can back');
  putBack.onclick = () => { closeModal(); canClick(); };
  const canNote = haveCan ? "🪣 You're holding the watering can. Put it back when you're done (or click its spot under the small window)." : holder ? `🪣 ${holder.name} has the watering can right now.` : '🪣 The watering can is on the floor under the small window (top left): click it to pick it up.';
  const log = plantHistory(id);
  const list = el('ol', { class: 'plant-log' }, ...log.map((w) => {
    const o = state.players[w.by];
    return el('li', { class: w.by === p.id ? 'me' : '' }, renderHead(o.look, 2), el('b', {}, o.name + (w.by === p.id ? ' (you)' : '')), el('small', {}, when(w.at)));
  }));
  openModal(
    el('h3', {}, `${pl.icon} ${pl.name}`),
    el('p', { class: 'hint' }, `${pl.where[0].toUpperCase()}${pl.where.slice(1)}. It needs water once a day.`),
    ...(dead ? [] : [el('p', {}, today ? `💧 Already watered today by ${today.by === p.id ? 'you' : state.players[today.by].name} (${when(today.at)}).` : '💧 Not watered yet today.')]),
    el('p', { class: 'plant-health ' + h.stage }, healthTxt),
    ...(dead ? [] : [el('p', { class: 'hint' }, canNote)]),
    el('div', { class: 'row' }, ...(dead ? [replantBtn] : [water]), ...(haveCan ? [putBack] : [])),
    el('h4', { class: 'plant-log-title' }, `See who watered the ${pl.name.toLowerCase()} this past week`),
    log.length ? list : el('p', { class: 'hint' }, 'Nobody watered it this week. Poor thing!'),
  );
}

/** What they're doing right now, with who they're chatting with (queues aren't shown: click the place). */
function statusLine(o) {
  const st = statusById(statusOf(o));
  const by = heldInChat(o);
  if (by) return `${st.icon} Chatting with ${by.chatWith === EVERYONE ? `everyone (${by.name})` : by.name}`;
  const solo = soloChat();
  if (solo && solo.by === o) return `${st.icon} Chatting with ${solo.to.name}`;
  // the round table: alone it's chilling; with one other it's a chat with them; more, everyone
  if (st.id === 'table') {
    const there = stationLine('table').at;
    if (there.length <= 1) return '🪑 Chilling at the round table';
    if (there.length === 2) { const other = there.find((x) => x.id !== o.id); return `💬 Chatting with ${other ? other.name : 'someone'}`; }
    return '💬 Chatting with everyone at the round table';
  }
  if (st.id !== 'chatting' || !o.chatWith) return `${st.icon} ${st.label}`;
  if (o.chatWith === EVERYONE) return `${st.icon} Chatting with everyone`;
  const w = state.players[o.chatWith];
  return w ? `${st.icon} Chatting with ${w.name}${inOffice(w) ? '' : ' (online)'}` : `${st.icon} ${st.label}`;
}

function personCard(id, x, y) {
  const o = state.players[id];
  if (!o) return;
  const st = statusById(statusOf(o));
  const mine = o.id === state.meId;
  const visit = el('button', { class: 'btn small primary' }, mine ? '🌾 Go to my farm' : '🌾 Visit their farm');
  visit.onclick = () => setView('farm', o.id);
  const talk = el('button', { class: 'btn small' }, '💬 Chat'); // (online if they're away)
  talk.onclick = () => chatWith(o.id);
  const status = el('button', { class: 'btn small' }, '✏️ Set status');
  status.onclick = () => { closePop(); openStatusPicker(); };
  // testing: set anyone else's status until you clear it
  const control = el('button', { class: 'btn small' }, o.statusOverride ? '🎮 Control (on)' : '🎮 Control');
  control.onclick = () => { closePop(); openStatusPicker('all', o.id); };
  openPop(Math.max(10, x), y,
    el('div', { class: 'profile' },
      renderHead(o.look, 3),
      el('div', {},
        el('h4', {}, o.name + (mine ? ' (you)' : '')),
        el('div', { class: 'role' }, o.role || 'Room 439 · TC'),
      ),
    ),
    el('div', { class: 'meta status-line' }, statusLine(o)),
    ...(firstInToday()?.id === o.id ? [el('div', { class: 'meta' }, '🥇 First one in today')] : []),
    el('div', { class: 'row' }, visit, ...(mine ? [status] : [talk, control])),
  );
}

// ------------------------------------------------------------------ office interactions
/** Go somewhere in the office by setting your status. Not while TC is closed. */
function goTo(statusId, msg) {
  const closed = closedToday();
  if (closed) { toast(`🔒 TC is closed today (${closed}).`); return; }
  closePop(); closeModal();
  if (statusOf(me()) === statusId) return;
  setMyStatus(statusId, msg);
}

/**
 * Make a coffee (the mini game), if you're at the machine. While anyone is queued, you get
 * COFFEE_CUPS cups, then the machine goes to the next one.
 */
function coffeeGame() {
  const p = me();
  const l = lineOf(p, 'coffee');
  if (!l || l.at == null) return; // (not at the machine)
  const waiting = () => stationLine('coffee').queue.length > 0;
  if ((p.coffeeCups || 0) >= COFFEE_CUPS && waiting()) { leaveCoffee(); return; }
  openCoffee(p, () => save('coffee'), {
    cup: () => { p.coffeeCups = (p.coffeeCups || 0) + 1; },
    more: () => !((p.coffeeCups || 0) >= COFFEE_CUPS && waiting()),
  });
}
function leaveCoffee() {
  setMyStatus('working', `☕ That's your ${COFFEE_CUPS} cups: the next in the queue gets the machine. Back to 💻 Working.`);
}
// Every 2 seconds, at each place with a limit: a spot is free and someone's queued, so the first
// in the queue is asked (you: the Go box, the spot held meanwhile; a teammate you queued with
// 🎮 Control just goes). And at the coffee machine: you've had your cups and someone's waiting
// (and you're not making one): back to work.
setInterval(() => {
  const p = me();
  if (!p || $('#screen-main').hidden || closedToday()) return;
  for (const id of Object.keys(PLACES)) {
    let l = stationLine(id);
    if (state.offers?.[id] && !l.offer) { delete state.offers[id]; save('offer'); l = stationLine(id); } // (they left the queue)
    if (!l.offer && l.free && l.queue.length) {
      const next = l.queue[0];
      if (next.id === p.id) { state.offers = state.offers || {}; state.offers[id] = { to: p.id, at: Date.now() }; save('offer'); }
      else moveTo(next, id);
    }
  }
  const mine = Object.keys(PLACES).find((id) => { const o = stationLine(id).offer; return o && o.id === p.id; });
  if (mine) placeOffer(mine); else closePlaceOffer();
  const l = lineOf(p, 'coffee');
  const brewing = p.brewing && Date.now() < p.brewing.until;
  if (l && l.at != null && (p.coffeeCups || 0) >= COFFEE_CUPS && stationLine('coffee').queue.length && !brewing) leaveCoffee();
}, 2000);

/** Your turn at a place: a box in the middle of the screen until you answer Never mind or Go. */
function placeOffer(id) {
  const open = document.querySelector('.center-note.ask');
  if (open && open.dataset.place === id) return;
  closePlaceOffer();
  const p = me(), pl = PLACES[id];
  const answer = (fn) => () => { closePlaceOffer(); if (state.offers) delete state.offers[id]; fn(); save('offer'); };
  const go = el('button', { class: 'btn primary' }, 'Go');
  go.onclick = answer(() => { moveTo(p, id); toast(`${pl.icon} ${statusById(id).label}`); if (id === 'coffee') setTimeout(coffeeGame); });
  const no = el('button', { class: 'btn' }, 'Never mind');
  no.onclick = answer(() => { leaveQueue(p, id); toast(`Left the queue for the ${pl.name.toLowerCase()}.`); });
  const box = el('div', { class: 'center-note ask', role: 'dialog', 'aria-label': `${PLACE_NAME[id]} is free`, 'data-place': id },
    el('div', {}, `${pl.icon} ${PLACE_NAME[id]} is free. Go?`),
    el('div', { class: 'row' }, no, go));
  document.body.append(box);
  shieldFromGame(box);
}
function closePlaceOffer() { document.querySelectorAll('.center-note.ask').forEach((n) => n.remove()); }

/** Clicking a place with a limit: who's there, its queue, and one button (go, join, or leave the queue). */
function stationCard(id, x, y) {
  const p = me(), pl = PLACES[id];
  const l = stationLine(id);
  const mine = lineOf(p, id);
  const here = mine && mine.at != null, queued = mine && mine.wait != null;
  const b = el('button', { class: 'btn small primary' },
    here ? (id === 'coffee' ? 'Make a coffee' : "You're here") : queued ? 'Leave the queue' : l.free && !l.queue.length ? pl.go : 'Join the queue');
  b.disabled = here && id !== 'coffee';
  b.onclick = () => {
    if (here) { closePop(); coffeeGame(); return; }
    if (queued) {
      closePop(); leaveQueue(p, id);
      if (state.offers && state.offers[id] && state.offers[id].to === p.id) delete state.offers[id];
      save('queue'); toast(`Left the queue for the ${pl.name.toLowerCase()}.`); return;
    }
    goTo(id, `${pl.icon} ${statusById(id).label}`);
    if (id === 'coffee') coffeeGame(); // (got a spot: straight to the mini game)
  };
  const name = (o) => o.name + (o.id === p.id ? ' (you)' : '');
  openPop(Math.max(10, x - 80), y,
    el('h4', {}, `${pl.icon} ${pl.name}`),
    el('div', { class: 'meta' }, `${l.at.length}/${STATION_CAP[id]}: ${l.at.length ? l.at.map(name).join(', ') : 'nobody'}`),
    el('div', { class: 'meta' }, l.queue.length ? 'Queue:' : 'Queue: nobody'),
    ...(l.queue.length ? [el('ol', { class: 'queue-list' }, ...l.queue.map((o) => el('li', { class: o.id === p.id ? 'me' : '' }, name(o))))] : []),
    el('div', { class: 'row' }, b));
  $('#pop').classList.add('small');
}

/** The wall clock up close, with the time and the time zone, ticking while it's open. */
function clockCard() {
  const SIZE = 440; // drawn at twice the size it shows, so it stays sharp
  const cv = el('canvas', { width: SIZE, height: SIZE, class: 'clock-big' });
  const time = el('div', { class: 'clock-time' });
  const zone = el('div', { class: 'meta' });
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const draw = () => {
    if (t && (!cv.isConnected || $('#modal').hidden)) { clearInterval(t); return; } // (closed)
    const now = new Date();
    drawBigClock(cv.getContext('2d'), SIZE, now);
    time.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    const short = now.toLocaleTimeString([], { timeZoneName: 'short' }).split(' ').pop();
    zone.textContent = `${short} · ${tz.replace(/_/g, ' ')}`;
  };
  let t = null;
  draw();
  openModal(el('h3', {}, '🕒 Clock'), el('div', { class: 'clock-wrap' }, cv, time, zone));
  t = setInterval(draw, 100); // (the second hand sweeps)
}

/** A small card with one "go there" button, by where you clicked (your own desk). */
function placeCard(x, y, title, statusId, label) {
  const here = statusOf(me()) === statusId;
  const b = el('button', { class: 'btn small primary' }, here ? "You're here" : label);
  b.disabled = here;
  b.onclick = () => goTo(statusId, `${statusById(statusId).icon} ${statusById(statusId).label}`);
  openPop(Math.max(10, x - 80), y, el('h4', {}, title), el('div', { class: 'row' }, b));
  $('#pop').classList.add('small');
}

/** The door: step out of the office (every status that isn't in the room), or come back in. */
function doorCard() {
  const p = me();
  const now = statusOf(p);
  const grid = el('div', { class: 'status-grid' });
  STATUSES.filter((s) => !s.inRoom).forEach((s) => {
    const b = el('button', { class: 'status-opt', 'aria-pressed': String(now === s.id) }, el('span', { class: 'ico' }, s.icon), el('span', {}, s.id === 'ooo' ? 'Leave for the day' : s.label));
    b.onclick = () => goTo(s.id, s.id === 'ooo' ? '👋 You left for the day. See you tomorrow!' : `${s.icon} ${s.label}`);
    grid.append(b);
  });
  const back = el('button', { class: 'btn primary' }, '💼 Come back in');
  back.onclick = () => goTo('working', "💼 You're back at your desk.");
  openModal(el('h3', {}, '🚪 Heading out?'), grid,
    ...(statusById(now).inRoom ? [] : [el('div', { class: 'row' }, back)]));
}

/** Clicking a desk: yours to work at; anyone else's shows what it looks like from their chair. */
function cubicleCard(deskId, x, y) {
  const owner = deskOwner(deskId);
  if (!owner) return;
  if (owner.id === state.meId) { placeCard(x, y, '💻 Your desk', 'working', 'Work here'); return; }
  const cv = el('canvas', { width: 600, height: 390, class: 'snapshot' });
  drawCubicleSnapshot(cv, owner);
  openModal(el('h3', {}, `${owner.name}'s desk`), el('div', { class: 'snapshot-wrap' }, cv));
}

/** Clicking the TV: the weather in detail (and who's on the call during the meeting). */
function tvCard() {
  const w = weatherNow();
  const parts = [el('h3', {}, '📺 Weather')];
  if (meetingNow() === 'room351') parts.push(el('p', {}, 'The Tuesday team meeting is on, in room 351 this week. Everyone is over there.'));
  else if (meetingNow()) {
    const remote = callFaces().map((f) => f.name);
    parts.push(el('p', {}, `The Tuesday team meeting is on.${remote.length ? ` On the call from home: ${remote.join(', ')}.` : ' Nobody is calling in from home.'}`));
  }
  if (!w) {
    parts.push(el('p', {}, `Checking the weather in ${OFFICE_WEATHER.name}…`));
  } else {
    const deg = `°${w.unit}`;
    const [icon, label] = KIND_LABEL[w.kind] || KIND_LABEL.cloudy;
    const hourFmt = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric' });
    const dayFmt = (d, i) => (i === 0 ? 'Today' : new Date(d + 'T12:00').toLocaleDateString([], { weekday: 'short' }));
    const today_ = w.days[0];
    parts.push(
      el('div', { class: 'wx-now' }, el('span', { class: 'wx-icon' }, icon), el('div', {}, el('div', { class: 'wx-temp' }, `${Math.round(w.temp)}${deg}`), el('div', {}, `${label} in ${w.place}`))),
      el('p', {}, `Feels like ${Math.round(w.feels)}${deg} · Humidity ${w.humidity}% · Wind ${Math.round(w.wind)} ${w.windUnit}${today_ ? ` · Today ${Math.round(today_.hi)}${deg} / ${Math.round(today_.lo)}${deg}` : ''}`),
      el('h4', {}, 'Next few hours'),
      el('div', { class: 'wx-row' }, ...w.hours.map((h) => el('div', { class: 'wx-cell' }, el('small', {}, hourFmt(h.time)), el('span', {}, KIND_LABEL[h.kind][0]), el('b', {}, `${Math.round(h.temp)}°`), h.rain !== null ? el('small', {}, `💧${h.rain}%`) : null))),
      el('h4', {}, 'Next days'),
      el('div', { class: 'wx-row' }, ...w.days.map((d, i) => el('div', { class: 'wx-cell' }, el('small', {}, dayFmt(d.date, i)), el('span', {}, KIND_LABEL[d.kind][0]), el('b', {}, `${Math.round(d.hi)}° / ${Math.round(d.lo)}°`), d.rain !== null ? el('small', {}, `💧${d.rain}%`) : null))),
      el('p', { class: 'hint' }, `Updated ${new Date(w.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Weather data by Open-Meteo.com.`),
    );
  }
  openModal(...parts);
}

// ------------------------------------------------------------------ farm interactions
function iconCanvas(sprite, size = 32) {
  return canvasFrom(spriteCanvas(sprite), size / 2, size / 2);
}

function choreLabel(c) {
  if (c.optional) { // compost
    const left = c.last === undefined || c.last === null ? 0 : Math.max(0, c.def.every - (today() - c.last));
    return left ? `+${c.def.bonus}% · ${left} day${left > 1 ? 's' : ''} left` : `Sells for +${c.def.bonus}%`; // (the cost is on the button)
  }
  if (!c.due) {
    const next = c.def.every - (today() - c.last);
    return next <= 0 ? 'done' : next === 1 ? 'done · again tomorrow' : `done · again in ${next} work days`;
  }
  return c.danger ? '⚠️ due now — it dies if skipped!' : 'due today';
}

const seasonName = (id) => SEASONS.find((s) => s.id === id).name.toLowerCase();

function itemCard({ ownerId, slotIdx, uid, x, y }) {
  const owner = state.players[ownerId];
  const slot = owner.farm.slots[slotIdx];
  const item = slot.items.find((i) => i.uid === uid);
  if (!item) return;
  const def = getItemDef(slot.packId, item.itemId);
  const pack = getPack(slot.packId);
  const isMine = ownerId === state.meId;
  const ready = isReady(item, def);
  const head = [el('h4', {}, `${def.name}${isMine ? '' : ` · ${owner.name}'s`}`)];
  const goal = target(item, def);
  let meta;
  const price = sellPrice(slot, def, item), bonus = harvestBonus(slot, item); // (more while its compost is fresh)
  const priceText = bonus ? `${price} 🍞 (+${bonus}% compost)` : `${price} 🍞`;
  const firstCare = choresFor(slot, item).find((c) => c.due && !c.optional);
  if (item.dead) meta = `It ${pack.lossText || 'died'}. 😢`;
  else if (ready) meta = def.harvest.mode === 'once' ? `Ready to harvest! Sells for ${priceText}` : `Ready! Collect ${def.harvest.name} for ${priceText}`;
  else if (isMine && !item.progress && firstCare) meta = `Just planted: give it its first ${firstCare.def.label.toLowerCase()} to start it growing (ready in ${goal} cared-for work days).`;
  else meta = `Growing: ${Math.min(item.progress, goal)} of ${goal} cared-for work days${item.harvests ? ` · harvested ${item.harvests}${def.harvest.times ? ` of ${def.harvest.times}` : '×'}` : ''}`;
  head.push(el('div', { class: 'meta' }, meta));
  if (item.weeds) head.push(el('div', { class: 'meta' }, '🌿 Someone covered it in weeds!'));
  const list = el('div', { class: 'list' });

  if (isMine) {
    if (item.dead) {
      const b = el('button', { class: 'btn small' }, 'Clear it away');
      b.onclick = () => { removeItem(owner, slotIdx, uid); closePop(); };
      list.append(b);
    } else {
      if (ready) {
        const b = el('button', { class: 'btn primary' }, `${def.harvest.mode === 'once' ? 'Harvest & sell' : `Collect ${def.harvest.name}`} (+${price} 🍞)`);
        b.onclick = () => { const g = harvest(owner, slotIdx, uid); toast(`+${g} 🍞`); closePop(); };
        list.append(b);
      }
      choresFor(slot, item).forEach((c) => {
        const icon = c.id === '_weeds' ? el('span', {}, '🌿') : iconCanvas(pack.chores[c.id].icon);
        // the button just says what it does ("Water", "Compost"); the price is in the small text
        // already composted: the button just says so (no price), so it stays short
        const done = c.optional && !c.due;
        const btn = el('button', { class: 'btn small' + (c.due ? ' primary' : '') }, done ? '✓ Done' : c.def.cost ? `${c.def.label} · ${c.def.cost} 🍞` : c.def.label);
        btn.disabled = !c.due || !!closedToday();
        btn.onclick = () => {
          let s;
          try { s = doChore(owner, slotIdx, uid, c.id); } catch (e) { toast(e.message); return; }
          bus.emit('farm:cared', [uid]);
          if (s) toast(`✨ You found a spell: ${SPELLS[s].name} ${SPELLS[s].icon}`, 4000);
          itemCard({ ownerId, slotIdx, uid, x, y });
        };
        list.append(el('div', { class: 'line' }, icon, el('span', {}, c.def.label + (c.def.scope === 'zone' ? ' (whole land)' : ''), el('small', {}, closedToday() ? `TC is closed today (${closedToday()})` : choreLabel(c))), btn));
      });
    }
  } else {
    const me_ = me();
    const offensive = Object.entries(SPELLS).filter(([id, s]) => s.target === 'other' && me_.spells[id] > 0);
    // steal it: one thing per person each work week, if it's ready (a Shield stops it)
    if (ready) {
      const ok = canStealFrom(me_, owner);
      const b = el('button', { class: 'btn primary' }, `🕵️ Steal the ${def.harvest.name} (+${price} 🍞)`);
      b.disabled = !ok;
      b.onclick = () => { try { toast(stealItem(me_, owner, slotIdx, uid), 4500); } catch (e) { toast(e.message); } closePop(); };
      list.append(b, el('p', { class: 'meta' }, ok ? `You can take one thing from ${owner.name} each week. They won't know it was you.` : `You already took something from ${owner.name} this week.`));
    }
    if (item.dead) list.append(el('p', {}, 'Nothing to do here.'));
    else if (!offensive.length) list.append(el('p', { class: 'meta' }, 'You have no spells to cast. Take care of your own farm (watering...) to find some.'));
    offensive.forEach(([id, s]) => {
      const b = el('button', { class: 'btn small' }, 'Cast');
      b.onclick = () => { const msg = castSpell(me_, owner, id, slotIdx, uid); toast(msg, 4000); closePop(); };
      list.append(el('div', { class: 'line' }, el('span', { style: 'font-size:22px' }, s.icon), el('span', {}, `${s.name} ×${me_.spells[id]}`, el('small', {}, s.desc)), b));
    });
  }
  openPop(x, y, ...head, list);
}

// Choosing where to plant: after picking something in the catalog, the free spots on the land
// light up; click one to buy and plant it there (Esc or the ✖ button cancels).
function startPlacing(slotIdx, item) {
  placing = { slotIdx, item };
  bus.emit('farm:placing', { slotIdx, name: item.name });
  toast(`Click an empty spot to put your ${item.name.toLowerCase()} there. (Esc to cancel)`, 4500);
}
function stopPlacing() {
  if (!placing) return;
  placing = null;
  bus.emit('farm:placing', null);
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && placing) { stopPlacing(); toast('Cancelled.'); } });
/** An empty spot was clicked: plant what you're placing there, or open the catalog for that spot. */
async function cellClicked({ slotIdx, cell }) {
  if (!placing || placing.slotIdx !== slotIdx) { stopPlacing(); openCatalog(slotIdx, cell); return; }
  const p = me(), it = placing.item;
  const pack = getPack(p.farm.slots[slotIdx].packId);
  stopPlacing();
  const ok = await confirmBox({
    icon: iconCanvas(it.sprites.ready, 48),
    title: `Buy a ${it.name.toLowerCase()} for ${it.cost} 🍞 and put it here?`,
    body: `You'll have ${p.bread - it.cost} 🍞 left. You can't get the bread back.`,
    yes: 'Yes, buy it', no: 'No, not now',
  });
  if (!ok) return;
  try { plant(p, slotIdx, it.id, cell); toast(`${pack.layout === 'plots' ? 'Planted' : 'Added'} a ${it.name.toLowerCase()}!`); } catch (e) { toast(e.message); }
}

/** The catalog popup, like the sketch's "seed catalog where they can buy stuff". */
function openCatalog(slotIdx, cell) {
  const p = me();
  const slot = p.farm.slots[slotIdx];
  const pack = getPack(slot.packId);
  if (!pack) return;
  const season = currentSeason();
  const sInfo = SEASONS.find((s) => s.id === season);
  const seasonal = pack.items.some((i) => i.seasons);
  const free = cell !== null && cell !== undefined ? cell : firstFreeCell(slot);
  const picked = cell !== null && cell !== undefined; // (they clicked an empty spot to get here)
  // what can be planted now first, cheapest first
  // only what can be planted this season (the sandbox shows everything), cheapest first
  const sorted = pack.items.filter((it) => inSeason(it)).sort((a, b) => a.cost - b.cost);
  const cards = sorted.map((it) => {
    const ok = inSeason(it);
    const b = el('button', { class: 'btn small primary' }, `Buy · ${it.cost} 🍞`); // (choosing the spot comes after, if needed)
    b.disabled = !ok || p.bread < it.cost || free < 0;
    b.onclick = async () => {
      // from the 🛒 button: you choose where it goes by clicking an empty spot on the land
      if (!picked) { closeModal(); startPlacing(slotIdx, it); return; }
      const ok = await confirmBox({
        icon: iconCanvas(it.sprites.ready, 48),
        title: `Buy a ${it.name.toLowerCase()} for ${it.cost} 🍞?`,
        body: `You'll have ${p.bread - it.cost} 🍞 left. You can't get the bread back.`,
        yes: 'Yes, buy it', no: 'No, not now',
      });
      if (!ok) return;
      try { plant(p, slotIdx, it.id, cell); toast(`${pack.layout === 'plots' ? 'Planted' : 'Added'} a ${it.name.toLowerCase()}!`); closeModal(); } catch (e) { toast(e.message); }
    };
    // short facts: "Ready in 4 days · Sells for 22 🍞 · Profit +7 🍞". A crop with several harvests
    // sells for all of them together ("Sells for 140 🍞 (5 harvests)").
    const h = it.harvest, times = h.mode === 'repeat' ? h.times : 1;
    const facts = [`Ready in ${it.growDays} day${it.growDays > 1 ? 's' : ''}`];
    if (times) {
      const total = h.sell * times;
      facts.push(`Sells for ${total} 🍞${times > 1 ? ` (${times} harvests)` : ''}`, `Profit ${total - it.cost >= 0 ? '+' : ''}${total - it.cost} 🍞`);
    } else facts.push(`Sells for ${h.sell} 🍞 every ${h.every} day${h.every > 1 ? 's' : ''}`); // (keeps producing: hens, cows...)
    // one row per item, stacked top to bottom: picture | name, description, facts | buy
    return el('div', { class: 'cat-row' + (ok ? '' : ' off') },
      iconCanvas(it.sprites.ready, 48),
      el('div', { class: 'cat-info' },
        el('div', { class: 'cat-name' }, el('b', {}, it.name),
          ...(it.seasons ? [el('span', { class: 'seasons', title: it.seasons.map(seasonName).join(', ') }, it.seasons.map((id) => SEASONS.find((s) => s.id === id).icon).join(' '))] : [])),
        ...(it.desc ? [el('p', { class: 'cat-desc' }, it.desc)] : []),
        el('small', {}, facts.join(' · ')),
        ...(ok ? [] : [el('small', { class: 'cat-season' }, `Only in ${it.seasons.map(seasonName).join(' or ')}`)]),
      ),
      b,
    );
  });
  const where = free < 0 ? 'This land is full: harvest something to make room.' : '';
  const extra = [];
  if (!SLOTS[slotIdx].packId && !slot.items.length) {
    const swap = el('button', { class: 'btn small' }, 'Use this land for a different pack');
    swap.onclick = () => { clearWildcard(p, slotIdx); closeModal(); setView('farm', p.id, null); };
    extra.push(el('div', { class: 'row', style: 'margin-top:12px' }, swap));
  }
  openModal(
    el('h3', {}, `🛒 ${pack.catalogName || `${pack.name} catalog`}`),
    el('p', {}, `${state.settings.sandbox ? 'Sandbox: every season. ' : `You have ${p.bread} 🍞${seasonal ? ` · ${sInfo.icon} ${sInfo.name} crops` : ''}. `}${where}`),
    ...catalogSections(pack, sorted, cards),
    ...extra,
  );
}

/**
 * The catalog split by the pack's "categories" (🥕 Vegetables, 🍓 Fruits, 🌷 Flowers...), with a
 * switch bar at the top to pick one; items without a category go under "Other". With no
 * categories it's one list. The last tab picked is remembered while the page is open.
 */
let catalogTab = null;
function catalogSections(pack, items, cards) {
  const cats = pack.categories || [];
  if (!cats.length) return [el('div', { class: 'catalog-list' }, ...cards)];
  const groups = [...cats.map((c) => ({ label: `${c.icon || ''} ${c.name}`.trim(), id: c.id })), { label: 'Other', id: '_other' }]
    .map((g) => ({ ...g, rows: cards.filter((_, i) => (g.id === '_other' ? !cats.some((c) => c.id === items[i].category) : items[i].category === g.id)) }))
    .filter((g) => g.rows.length || g.id !== '_other');
  const list = el('div', { class: 'catalog-list' });
  const bar = el('div', { class: 'cat-tabs', role: 'tablist' });
  const show = (g) => {
    catalogTab = g.id;
    [...bar.children].forEach((b) => b.setAttribute('aria-selected', String(b.dataset.id === g.id)));
    list.innerHTML = '';
    if (g.rows.length) list.append(...g.rows);
    else list.append(el('p', { class: 'hint' }, `No ${g.label.replace(/^\S+\s/, '').toLowerCase()} to plant this season.`));
  };
  groups.forEach((g) => {
    const b = el('button', { class: 'cat-tab', role: 'tab', 'data-id': g.id }, `${g.label} (${g.rows.length})`);
    b.onclick = () => show(g);
    bar.append(b);
  });
  show(groups.find((g) => g.id === catalogTab) || groups.find((g) => g.rows.length) || groups[0]);
  return [bar, list];
}

function unlockCard({ slotIdx, x, y }) {
  const p = me();
  const def = SLOTS[slotIdx];
  const pack = def.packId && getPack(def.packId);
  const b = el('button', { class: 'btn primary' }, `Unlock for ${def.cost} 🍞`);
  b.disabled = p.bread < def.cost;
  b.onclick = async () => {
    const ok = await confirmBox({ title: `Unlock the ${def.name.toLowerCase()} for ${def.cost} 🍞?`, body: `You'll have ${p.bread - def.cost} 🍞 left. You can't get the bread back.`, yes: 'Yes, unlock it', no: 'No, not now' });
    if (!ok) return;
    try {
      unlockSlot(p, slotIdx);
      closePop();
      toast(`The ${def.name.toLowerCase()} is yours!`);
      if (!def.packId) wildCard({ slotIdx, x, y }); else setView('farm', p.id, slotIdx);
    } catch (e) { toast(e.message); }
  };
  openPop(x, y,
    el('h4', {}, `🔒 ${def.name}`),
    el('div', { class: 'meta' }, pack ? pack.description || '' : 'A wildcard land. Once it is yours, pick any extra pack for it, like a coffee shop or an alien research center.'),
    el('div', { class: 'meta' }, `You have ${p.bread} 🍞.${p.bread < def.cost ? ` You need ${def.cost - p.bread} more. Harvest and sell to earn it.` : ''}`),
    b,
  );
}

function wildCard({ slotIdx, x, y }) {
  const p = me();
  const used = p.farm.slots.filter((s, i) => i !== slotIdx).map((s) => s.packId);
  const list = el('div', { class: 'list' });
  const choices = wildcardPacks().filter((pk) => !used.includes(pk.id));
  if (!choices.length) list.append(el('p', { class: 'meta' }, 'No extra packs to choose from. Add one in ⚙️ Settings → Packs.'));
  choices.forEach((pk) => {
    const b = el('button', { class: 'btn small primary' }, 'Choose');
    b.onclick = () => {
      try { chooseWildcard(p, slotIdx, pk.id); closePop(); toast(`This land is now your ${pk.name}!`); setView('farm', p.id, slotIdx); } catch (e) { toast(e.message); }
    };
    const cheapest = Math.min(...pk.items.map((i) => i.cost));
    list.append(el('div', { class: 'line' }, iconCanvas(pk.items[0].sprites.ready), el('span', {}, pk.name, el('small', {}, `${pk.description || ''} From ${cheapest} 🍞.`)), b));
  });
  openPop(x, y, el('h4', {}, 'What goes on this land?'), el('div', { class: 'meta' }, 'Pick any extra pack. Packs added in Settings show up here too.'), list);
}

function openSpellbook() {
  const p = me();
  const rows = Object.entries(SPELLS).map(([id, s]) => {
    const n = p.spells[id] || 0;
    const line = el('div', { class: 'line' }, el('span', { style: 'font-size:22px' }, s.icon), el('span', {}, `${s.name} ×${n}`, el('small', {}, s.desc)));
    if (s.target === 'self') {
      const b = el('button', { class: 'btn small primary' }, 'Use');
      b.disabled = !n;
      b.onclick = () => { toast(castSpell(p, p, id)); closeModal(); };
      line.append(b);
    } else line.append(el('small', {}, 'Visit a farm to cast'));
    return line;
  });
  openModal(el('h3', {}, '✨ Your spells'), el('p', {}, 'Spells drop at random while you take care of your farm (watering, compost...). Cast them on other people\'s farms by visiting them and clicking one of their things. They only see "someone" did it.'), el('div', { class: 'pop', style: 'position:static;width:auto;box-shadow:none;border:0;padding:0;background:none' }, el('div', { class: 'list' }, ...rows)));
}

// ------------------------------------------------------------------ settings
function openSettings() {
  const p = me();
  const lockedName = state.invite && state.invite.name;
  const name = el('input', { value: p.name, maxlength: 20, ...(lockedName ? { readonly: '' } : {}) });
  const saveName = el('button', { class: 'btn small' }, 'Save name');
  saveName.onclick = () => { const v = name.value.trim(); if (v) { p.name = v; save('name'); toast('Saved.'); } };
  const youRow = lockedName
    ? [el('div', { class: 'row field' }, name), el('p', { class: 'hint' }, 'Your name comes from your invitation code.')]
    : [el('div', { class: 'row field' }, name, saveName)];
  const demo = el('input', { type: 'checkbox', ...(state.settings.showDemo ? { checked: '' } : {}) });
  demo.onchange = () => { state.settings.showDemo = demo.checked; save('demo'); };
  // for testing in the evening: demo teammates normally go home from 6 PM to 7 AM
  const late = el('input', { type: 'checkbox', ...(state.settings.demoAfterHours ? { checked: '' } : {}) });
  late.onchange = () => { state.settings.demoAfterHours = late.checked; save('demo'); dailyCheckIn(); };

  const packList = el('div', { class: 'pack-list' });
  const drawPacks = () => {
    packList.innerHTML = '';
    allPacks().forEach((pk) => {
      const right = el('span', {}, pk.builtIn ? 'built in' : '');
      if (!pk.builtIn) {
        const rm = el('button', { class: 'btn small danger' }, 'Remove');
        rm.onclick = () => { state.customPacks = state.customPacks.filter((c) => c.id !== pk.id); loadPacks(state.customPacks); save('packs'); drawPacks(); };
        right.append(rm);
      }
      packList.append(el('div', { class: 'line' }, el('span', {}, el('b', {}, pk.name), ` · ${(pk.items || []).length} farm items, ${(pk.decorations || []).length} decorations`), right));
    });
  };
  drawPacks();
  const ta = el('textarea', { placeholder: '{\n  "id": "my-pack",\n  "name": "My Pack",\n  ...\n}' });
  const errs = el('div', { class: 'errors' });
  const add = el('button', { class: 'btn small primary' }, 'Check and add pack');
  add.onclick = () => {
    errs.innerHTML = '';
    let pk;
    try { pk = JSON.parse(ta.value); } catch (e) { errs.append(el('p', {}, `That isn't valid JSON: ${e.message}`)); return; }
    const problems = validatePack(pk);
    if (problems.length) { problems.forEach((m) => errs.append(el('p', {}, '• ' + m))); return; }
    if (allPacks().some((x) => x.id === pk.id && x.builtIn)) { errs.append(el('p', {}, 'A built-in pack already uses that id.')); return; }
    state.customPacks = state.customPacks.filter((c) => c.id !== pk.id).concat(pk);
    loadPacks(state.customPacks);
    save('packs');
    ta.value = '';
    drawPacks();
    toast(`Added ${pk.name}!`);
  };

  const exp = el('button', { class: 'btn small' }, '⬇️ Download my save');
  exp.onclick = () => {
    const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ ...state, invite: null }, null, 1)], { type: 'application/json' })), download: 'room439-save.json' });
    a.click();
  };
  const imp = el('input', { type: 'file', accept: '.json,application/json' });
  imp.onchange = async () => {
    try { replaceState(JSON.parse(await imp.files[0].text())); loadPacks(state.customPacks); toast('Save loaded.'); closeModal(); start(); }
    catch (e) { toast(e.message || 'Could not read that file.'); }
  };
  const skip = el('button', { class: 'btn small' }, '⏭️ Skip to the next work day');
  // Moves the farm/plant day forward. The real clock doesn't change, so it also opens the office:
  // the demo teammates come in (even after 5 PM) and you're checked in and working.
  skip.onclick = () => {
    state.settings.dayOffset = (state.settings.dayOffset || 0) + 1;
    state.settings.showDemo = true;
    state.settings.demoAfterHours = true;
    settleAll();
    dailyCheckIn(); // (only if you haven't checked in today yet)
    const p = me();
    if (statusOf(p) === 'ooo' || p.status === 'ooo') { p.status = 'working'; p.statusAt = Date.now(); }
    save('day');
    closeModal();
    toast("It's now the next work day (for testing). Everyone's in the office.", 4000);
  };
  // preview either kind of Tuesday meeting (Teams in the office, or room 351)
  const pv = state.settings.previewMeeting === true ? 'teams' : state.settings.previewMeeting || null;
  const previewBtn = (kind, label) => {
    const b = el('button', { class: 'btn small', 'aria-pressed': String(pv === kind) }, pv === kind ? '📺 Stop the meeting preview' : label);
    b.onclick = () => {
      state.settings.previewMeeting = pv === kind ? null : kind;
      save('meeting'); closeModal();
      toast(pv === kind ? 'Meeting preview off.' : `Meeting preview on. The real one is every Tuesday at 8:45 AM, for about 15 minutes; it alternates between Teams in the office and room 351. ${meetingKind(nextTuesday()) === 'teams' ? 'The next one is on Teams.' : 'The next one is in room 351.'}`);
    };
    return b;
  };
  const meet = el('span', { class: 'row' }, previewBtn('teams', '📺 Preview: Teams meeting in the office'), previewBtn('room351', '🚪 Preview: meeting in room 351'));
  const sbOn = !!state.settings.sandbox;
  const sandbox = el('button', { class: 'btn small', 'aria-pressed': String(sbOn) }, sbOn ? '🧪 Turn off the sandbox' : '🧪 Sandbox: unlimited bread, every land');
  sandbox.onclick = async () => {
    if (sbOn) {
      stopSandbox();
      closeModal();
      toast('Sandbox off. Your real bread, farm and cubicle are back.', 4000);
      setView(view, visiting, null);
      return;
    }
    const ok = await confirmBox({
      title: 'Turn on the sandbox?',
      body: 'You get unlimited bread, all six lands (the wildcards become a supermarket and a coffee shop), one of everything fully grown, and every crop in every season. Turning it off puts your real bread, farm and cubicle back.',
      yes: 'Yes, let me play', no: 'No',
    });
    if (!ok) return;
    startSandbox(me());
    closeModal();
    toast('Sandbox on: unlimited bread, every land open. 🧪', 4000);
    setView('farm', state.meId, null);
  };
  const party = el('button', { class: 'btn small' }, '🎉 Test the first-in confetti');
  party.onclick = () => { closeModal(); confetti(); toast("🥇 You're the first one in today! (Just a test: it doesn't count.)", 4000); };
  const unwater = el('button', { class: 'btn small' }, "💧 Reset today's watering");
  unwater.onclick = () => { resetTodayWatering(); save('water'); closeModal(); toast('💧 All three plants need water again, and the can is back under the window.'); };
  // pretend it's another season or weather: two dropdowns ("Real" = the real one). The scenery
  // outside, the office windows, the TV and the seed catalog follow them.
  const pick = (label, setting, options, done) => {
    const sel = el('select', { class: 'test-select' }, el('option', { value: '' }, '📅 Real'),
      ...options.map(([id, text]) => el('option', { value: id }, text)));
    sel.value = state.settings[setting] || '';
    sel.onchange = () => { state.settings[setting] = sel.value || null; save(setting); done(sel.value); };
    return el('label', { class: 'row' }, label, sel);
  };
  const seasons = pick('Season', 'seasonOverride', SEASONS.map((s) => [s.id, `${s.icon} ${s.name}`]), (id) => {
    const s = SEASONS.find((x) => x.id === currentSeason());
    toast(id ? `${s.icon} It's ${s.name.toLowerCase()} now (for testing).` : `${s.icon} Back to the real season.`);
  });
  const weathers = pick('Weather', 'weatherOverride', Object.entries(KIND_LABEL).map(([id, [icon, name]]) => [id, `${icon} ${name}`]), (id) => {
    toast(id ? `${KIND_LABEL[id][0]} ${KIND_LABEL[id][1]} now (for testing).` : '🌤️ Back to the real weather.');
  });
  // everyone you've taken control of goes back to their own day
  const freeAll = el('button', { class: 'btn small' }, '🔄 Everyone back to their own schedule');
  freeAll.onclick = () => {
    Object.values(state.players).forEach((x) => { if (x.statusOverride) { delete x.statusOverride; x.chatWith = null; } if (x.id !== state.meId) delete x.queues; });
    save('status'); closeModal(); toast('🔄 Everyone is back to their own schedule.');
  };
  const reset = el('button', { class: 'btn small danger' }, '🗑️ Start over');
  reset.onclick = () => { if (confirm('Delete your character, desk and farm in this browser?')) { resetAll(); loadPacks([]); closeModal(); start(); } };

  openModal(
    el('h3', {}, '⚙️ Settings'),
    el('section', {}, el('h4', {}, 'You'), ...youRow),
    el('section', {}, el('h4', {}, 'Demo teammates'), el('label', { class: 'row' }, demo, 'Show demo teammates (Ashley, Parker and friends) while you try things out'),
      el('label', { class: 'row' }, late, 'Keep the office open after hours, weekends and holidays (for testing; normally everyone goes home from 5 PM to 7 AM, and TC is closed on weekends and holidays)')),
    el('section', {}, el('h4', {}, 'Packs'), el('p', {}, 'Packs add new things to farm and new cubicle decorations. Paste a pack\'s JSON below. ', el('a', { href: REPO_DOCS, target: '_blank', rel: 'noopener' }, 'How to make a pack')), packList, el('div', { style: 'height:10px' }), ta, el('div', { class: 'row', style: 'margin-top:8px' }, add), errs),
    el('section', {}, el('h4', {}, 'Your save'), el('p', {}, 'Right now everything is saved in this browser only. Shared play comes next.'), el('div', { class: 'row' }, exp, imp)),
    el('section', {}, el('h4', {}, 'Testing'), el('div', { class: 'row' }, sandbox, skip, meet, party, unwater, freeAll, reset), el('div', { class: 'row', style: 'margin-top:8px' }, seasons, weathers)),
  );
}

// ------------------------------------------------------------------ friends, full screen, profile menu
/** Friends: the list opens beside the game and closes when you click anywhere else. */
function setPeople(open, mode = listMode) {
  if (peopleOpen === open && listMode === mode) return;
  peopleOpen = open;
  listMode = mode;
  if (mode !== 'friends') lastRank = mode;
  renderShell();
}
/** The Friends and Check-ins buttons share the panel: each opens it in its mode, or closes it. */
const togglePanel = (mode) => setPeople(!(peopleOpen && listMode === mode), mode);
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => toast("This browser won't go full screen here."));
}
const fullscreenLabel = () => { $('#fullscreen').textContent = document.fullscreenElement ? '🗗 Exit full screen' : '⛶ Full screen'; };

/** Clicking your profile picture: settings, your look, your cubicle and the weather. */
function profileMenu() {
  const r = $('#profile').getBoundingClientRect();
  const p = me();
  const item = (icon, label, fn) => {
    const b = el('button', { class: 'item' }, el('span', {}, icon), el('span', {}, label));
    b.onclick = () => { closePop(); fn(); };
    return b;
  };
  openPop(r.right - 312, r.bottom - 12,
    el('h4', {}, p.name),
    el('div', { class: 'meta' }, statusLine(p)),
    el('div', { class: 'profile-menu' },
      item('🪴', 'Decorate my desk', () => goCubicle(false)), // (clicking your desk on the map is for working there)
      item('👕', 'Change my look', goWardrobe),
      item('📺', 'Weather', tvCard),
      item('⚙️', 'Settings', openSettings),
      statusOf(p) === 'ooo' ? item('💼', 'Back to work', () => setMyStatus('working', "💼 You're back at work.")) : item('👋', 'Leave for the day', () => setMyStatus('ooo', '👋 You left for the day. See you tomorrow!')),
    ),
  );
}

// ------------------------------------------------------------------ wiring
['#pop', '#modal', '#overlay', '#viewing', '#toasts', '#farm-tools'].forEach((sel) => shieldFromGame($(sel)));
// a click anywhere outside the friends list (and the cards it opens) closes it
document.addEventListener('pointerdown', (e) => {
  if (peopleOpen && !e.target.closest('#players, #toggle-people, #toggle-ranking, #pop, #modal, #confirm')) setPeople(false);
}, true);
$('#quick-farm').onclick = () => (view === 'farm' && visiting === state.meId ? setView('office') : setView('farm', state.meId));
$('#toggle-people').onclick = () => togglePanel('friends');
// Rankings: opens on the last ranking tab you looked at (check-ins or plant care), or closes
$('#toggle-ranking').onclick = () => {
  const rankOpen = peopleOpen && listMode !== 'friends';
  setPeople(!rankOpen, rankOpen ? listMode : lastRank);
};
$('#fullscreen').onclick = toggleFullscreen;
document.addEventListener('fullscreenchange', fullscreenLabel);
fullscreenLabel();
$('#profile').onclick = profileMenu;
$('#set-status').onclick = () => openStatusPicker();

const client = (x, y) => {
  const canvas = document.querySelector('#game canvas');
  const r = canvas.getBoundingClientRect();
  const s = r.width / 480;
  return [r.left + x * s, r.top + y * s];
};
bus.on('office:person', (id) => {
  if (state.players[id]) personCard(id, window.innerWidth / 2 - 150, 120);
});
bus.on('office:cubicle', ({ id, x, y }) => { const [cx, cy] = client(x, y); cubicleCard(id, cx, cy); });
bus.on('office:spot', ({ kind, x, y }) => {
  const [cx, cy] = client(x, y);
  if (kind === 'door') doorCard();
  else stationCard(kind === 'station' ? 'tc' : kind, cx, cy);
});
bus.on('office:clock', () => clockCard());
bus.on('office:tv', () => tvCard());
bus.on('office:plant', (id) => plantCard(id)); // (look from anywhere; watering needs you here)
bus.on('office:can', () => (inOffice(me()) ? canClick() : toast("🚪 You're not in the office right now.")));
bus.on('office:coffee', ({ x, y }) => { const [cx, cy] = client(x, y); stationCard('coffee', cx, cy); });
// a mosaic door: slide it open or shut (until its owner changes status)
bus.on('office:mosaic', (deskId) => {
  if (meetingNow()) { toast('🚪 The doors stay open during the meeting.'); return; }
  const shut = doorShut(deskId);
  state.doors = state.doors || {};
  state.doors[deskId] = shut ? 'open' : 'closed';
  save('door');
  toast(shut ? '🚪 You slid the door open.' : '🚪 You slid the door shut.');
});
bus.on('office:whiteboard', () => openWhiteboard());
bus.on('farm:open', (d) => setView('farm', d.ownerId, d.slotIdx));
bus.on('farm:item', (d) => { const [x, y] = client(d.x, d.y); itemCard({ ...d, x, y }); });
bus.on('farm:cell', (d) => cellClicked(d));
bus.on('farm:unlock', (d) => { const [x, y] = client(d.x, d.y); unlockCard({ ...d, x, y }); });
bus.on('farm:wild', (d) => { const [x, y] = client(d.x, d.y); wildCard({ ...d, x, y }); });

onChange(() => { if (!$('#screen-main').hidden) renderShell(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closePop(); closeModal(); setPeople(false); } });
window.addEventListener('resize', () => setTimeout(positionFarmTools, 40));
// the real time, in the top bar
const tickClock = () => {
  const now = new Date();
  const closed = closedToday(now), meeting = !closed && meetingNow();
  const note = closed ? ` · 🔒 TC closed (${closed})` : meeting === 'room351' ? ' · 🚪 Meeting in room 351' : meeting ? ' · 📺 Team meeting (Teams)' : '';
  $('#clock').textContent = `🕒 ${now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}${note}`;
};
tickClock();
setInterval(tickClock, 1000);
// chats end by themselves after CHAT_MINUTES: back to Working (the demo teammates' too)
let chatMinuteShown = new Date().getMinutes() >= CHAT_MINUTES;
setInterval(() => {
  if ($('#screen-main').hidden) return;
  const p = me();
  if (p && p.status === 'chatting' && Date.now() - (p.statusAt || 0) >= CHAT_MINUTES * 60e3) {
    setMyStatus('working', `💬 Chat's over (${CHAT_MINUTES} minutes). Back to 💻 Working.`);
  }
  const past = new Date().getMinutes() >= CHAT_MINUTES;
  if (past !== chatMinuteShown) { chatMinuteShown = past; renderShell(); }
}, 10 * 1000);
// every minute: the hour changed (demo teammates move on; 5 PM ends the day), or a new work day
// started while the page is open (settle the farms)
let settledDay = today(), shownHour = new Date().getHours();
setInterval(() => {
  if (new Date().getHours() !== shownHour) {
    shownHour = new Date().getHours();
    if (!$('#screen-main').hidden) {
      renderShell();
      const p = me();
      if (shownHour === LEAVE_HOUR && p && statusOf(p) === 'ooo' && p.status !== 'ooo') {
        toast("🕔 It's 5 PM: you've left for the day. Set a status if you're staying late.", 6000);
        save('leave');
      }
    }
  }
  const d = today();
  if (!$('#screen-main').hidden) dailyCheckIn(); // (left open past midnight: check in for the new day)
  if (d === settledDay) return;
  settledDay = d;
  settleAll(); save('tick');
}, 60 * 1000);

start();
