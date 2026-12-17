import Phaser from 'phaser';
import './style.css';
import OfficeScene from './scenes/OfficeScene.js';
import FarmScene from './scenes/FarmScene.js';
import { state, save, me, players, newPlayer, seedDemo, STATUSES, statusOf, statusById, onChange, resetAll, replaceState, today, SLOTS, SEASONS, currentSeason } from './state.js';
import { loadPacks, allPacks, getPack, getItemDef, validatePack } from './packs.js';
import { renderHead } from './character.js';
import { spriteCanvas } from './pixel.js';
import { deskById } from './room.js';
import { bus, layoutLabels } from './bus.js';
import { settleAll, choresFor, isReady, target, plant, unlockSlot, chooseWildcard, clearWildcard, wildcardPacks, doChore, doAllChores, harvest, removeItem, castSpell, SPELLS, inSeason, firstFreeCell, dueCount, usable } from './farm.js';
import { checkInvite, invitesEnabled, inviteStillValid } from './invites.js';
import { watchWeather, findCity, weatherNow, KIND_LABEL } from './weather.js';
import { meetingNow } from './meeting.js';
import { placePeople, callFaces } from './scenes/OfficeScene.js';
import { $, el, toast, showScreen, openPop, closePop, openModal, closeModal, canvasFrom, shieldFromGame } from './ui/dom.js';
import { openWardrobe } from './ui/wardrobe.js';
import { openCubicle, drawCubicleSnapshot } from './ui/cubicle.js';
import { getDecoration } from './packs.js';

const REPO_DOCS = 'https://github.com/xychen5165/tc439/blob/main/docs/PACKS.md';

loadPacks(state.customPacks);
seedDemo();
settleAll();
save('boot');
watchWeather(state.settings.weather);

let game = null;
let view = 'office';
let visiting = null; // whose farm is open
let openSlot = null; // which land is open up close (null = the farm space)

// ------------------------------------------------------------------ flow
function start() {
  if (!inviteStillValid(state.invite)) { goInvite(); return; }
  const p = me();
  const lockedName = state.invite && state.invite.name;
  if (p && lockedName && p.name !== lockedName) { p.name = lockedName; save('name'); }
  if (!p) {
    showScreen('screen-wardrobe');
    openWardrobe(null, '', ({ look, name }) => {
      const np = newPlayer({ name: lockedName || name, look });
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

function goCubicle(firstTime) {
  showScreen('screen-cubicle');
  $('#c-back').onclick = () => goWardrobe();
  $('#c-done').textContent = firstTime ? 'Enter Room 439 →' : 'Save and go back →';
  openCubicle(me(), () => goMain());
}

function goWardrobe() {
  const p = me();
  showScreen('screen-wardrobe');
  openWardrobe(p.look, p.name, ({ look, name }) => { p.look = look; p.name = name; save('look'); p.deskId ? goMain() : goCubicle(true); }, state.invite && state.invite.name);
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
      backgroundColor: '#2b2131',
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [OfficeScene, FarmScene],
    });
    game.scale.on('resize', () => setTimeout(() => { layoutLabels(); positionFarmTools(); }, 20));
  }
  setView(view, visiting, openSlot);
  renderShell();
}

/** v: 'office' or 'farm'. For the farm: whose (ownerId) and which land (slotIdx, null = farm space). */
function setView(v, ownerId = null, slotIdx = null) {
  view = v;
  visiting = v === 'farm' ? ownerId || state.meId : null;
  openSlot = v === 'farm' ? slotIdx : null;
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
  $('#go-office').setAttribute('aria-pressed', String(view === 'office'));
  $('#go-farm').setAttribute('aria-pressed', String(view === 'farm' && visiting === p.id));
  $('#my-coins').textContent = `🍞 ${p.bread}`;
  $('#my-coins').title = 'Your bread';
  const prof = $('#profile');
  prof.innerHTML = '';
  prof.append(renderHead(p.look, 3));

  // farm buttons in the action bar (whole farm)
  const fa = $('#farm-actions');
  fa.innerHTML = '';
  if (view === 'farm' && visiting === p.id) {
    const due = p.farm.slots.reduce((n, s) => n + dueCount(s), 0);
    const all = el('button', { class: 'btn' }, `🧺 Do all chores${due ? ` (${due})` : ''}`);
    all.disabled = !due;
    all.onclick = () => choresDone(doAllChores(p));
    const sp = el('button', { class: 'btn' }, `✨ Spells (${Object.values(p.spells).reduce((a, b) => a + b, 0)})`);
    sp.onclick = () => openSpellbook();
    fa.append(all, sp);
  }

  // viewing banner when on someone else's farm
  const vb = $('#viewing');
  if (view === 'farm' && visiting !== p.id) {
    const o = state.players[visiting];
    vb.hidden = false;
    vb.innerHTML = '';
    const back = el('button', { class: 'btn small' }, '← My farm');
    back.onclick = () => setView('farm', p.id);
    vb.append(el('span', {}, `Visiting ${o ? o.name : '?'}'s farm. Look, don't touch… unless you have a spell. 😈`), back);
  } else vb.hidden = true;

  renderFarmTools();
  renderPlayers();
  renderStatusBar();
  renderLog();
}

function choresDone(r) {
  toast(`Did ${r.n} chore${r.n === 1 ? '' : 's'}.`);
  r.spells.forEach((s) => toast(`✨ Found a spell: ${SPELLS[s].name} ${SPELLS[s].icon}`, 4000));
}

/** The round buttons down the left side of a land, like the sketch. */
function renderFarmTools() {
  const box = $('#farm-tools');
  const p = me();
  const onLand = view === 'farm' && openSlot !== null;
  box.hidden = !onLand;
  box.innerHTML = '';
  if (!onLand) return;
  const mine = visiting === p.id;
  const tool = (icon, label, onclick, badge) => {
    const b = el('button', { class: 'tool', title: label, 'aria-label': label }, icon, badge ? el('span', { class: 'badge' }, String(badge)) : null);
    b.onclick = onclick;
    box.append(b, el('span', { class: 'tool-label' }, label));
  };
  if (mine) {
    const slot = p.farm.slots[openSlot];
    const pack = usable(slot) && getPack(slot.packId);
    tool('🛒', 'Catalog', () => openCatalog(openSlot, null));
    tool('🧺', 'Chores', () => choresDone(doAllChores(p, openSlot)), dueCount(slot));
    tool('✨', 'Spells', () => openSpellbook(), Object.values(p.spells).reduce((a, b) => a + b, 0));
    if (pack) box.firstChild.title = pack.catalogName || `${pack.name} catalog`;
  } else tool('✨', 'Spells', () => openSpellbook());
  tool('⬅️', 'Farm space', () => setView('farm', visiting, null));
  positionFarmTools();
}

function positionFarmTools() {
  const box = $('#farm-tools');
  const canvas = document.querySelector('#game canvas');
  if (!box || !canvas || box.hidden) return;
  const cr = canvas.getBoundingClientRect(), sr = document.querySelector('.stage').getBoundingClientRect();
  const s = cr.width / 480;
  Object.assign(box.style, { left: `${cr.left - sr.left}px`, top: `${cr.top - sr.top}px`, width: `${58 * s}px`, height: `${cr.height}px` });
}

function renderPlayers() {
  const p = me();
  $('#list-title').textContent = view === 'farm' ? 'Visit a farm · ranked by bread' : "Who's here · ranked by bread";
  const ol = $('#player-list');
  ol.innerHTML = '';
  const list = players().sort((a, b) => b.bread - a.bread);
  list.forEach((o, i) => {
    const st = statusById(statusOf(o));
    const desk = o.deskId && deskById(o.deskId);
    const li = el('li', { class: o.id === p.id ? 'me' : '', title: view === 'farm' ? `Visit ${o.name}'s farm` : `${o.name}: ${st.label}` },
      el('span', { class: 'rank' }, i === 0 ? '👑' : String(i + 1)),
      renderHead(o.look, 2),
      el('span', { class: 'who' }, el('b', {}, o.name + (o.id === p.id ? ' (you)' : '')), el('small', {}, `${st.icon} ${st.label}`)),
      el('span', { class: 'worth' }, `${o.bread} 🍞`),
    );
    li.onclick = () => {
      if (view === 'farm') setView('farm', o.id);
      else personCard(o.id, li.getBoundingClientRect().left - 300, li.getBoundingClientRect().top);
    };
    if (desk && view === 'office') li.querySelector('small').title = desk.label;
    ol.append(li);
  });
}

function renderStatusBar() {
  const p = me();
  const bar = $('#statusbar');
  bar.innerHTML = '';
  bar.append(el('span', { class: 'label' }, 'Set status:'));
  STATUSES.forEach((s) => {
    const b = el('button', { class: 'btn small', 'aria-pressed': String(p.status === s.id) }, `${s.icon} ${s.label}`);
    b.onclick = () => {
      p.status = s.id; p.statusAt = Date.now(); save('status');
      toast(s.inRoom ? `You're now: ${s.label}` : `${s.label}. Your desk will look empty until you're back.`);
    };
    bar.append(b);
  });
}

function renderLog() {
  const p = me();
  const box = $('#farm-log');
  box.innerHTML = '';
  if (view !== 'farm' || visiting !== p.id) return;
  box.append(el('h4', {}, '📰 Farm news'));
  if (!p.farm.log.length) box.append(el('p', {}, 'Nothing yet. Keep up with your chores!'));
  p.farm.log.slice(0, 8).forEach((l) => box.append(el('p', {}, l.text)));
}

function personCard(id, x, y) {
  const o = state.players[id];
  if (!o) return;
  const st = statusById(statusOf(o));
  const desk = o.deskId && deskById(o.deskId);
  const visit = el('button', { class: 'btn small primary' }, '🌾 Visit their farm');
  visit.onclick = () => setView('farm', o.id);
  openPop(Math.max(10, x), y,
    el('h4', {}, o.name),
    el('div', { class: 'meta' }, `${st.icon} ${st.label}${desk ? ` · ${desk.label}` : ''}${o.demo ? ' · demo teammate' : ''}`),
    el('div', { class: 'meta' }, `${o.bread} 🍞`),
    visit,
  );
}

// ------------------------------------------------------------------ office interactions
/** Clicking a cubicle: your own opens the editor; anyone else's opens a look at what they're up to. */
function cubicleCard(deskId) {
  const p = me();
  const owner = Object.values(state.players).find((o) => o.deskId === deskId && (!o.demo || state.settings.showDemo));
  if (!owner) return;
  if (owner.id === p.id) { goCubicle(false); return; }
  const st = statusById(statusOf(owner));
  const cv = el('canvas', { width: 360, height: 320, class: 'snapshot' });
  drawCubicleSnapshot(cv, deskId, placePeople(), owner.decor);
  const things = Object.values(owner.decor || {}).map(getDecoration).filter(Boolean).map((d) => d.name);
  const where = st.inRoom ? (st.place === 'desk' || st.place === 'eat' ? 'At their desk' : 'Somewhere in the room') : 'Not in the room';
  const visit = el('button', { class: 'btn small primary' }, '🌾 Visit their farm');
  visit.onclick = () => { closeModal(); setView('farm', owner.id); };
  openModal(
    el('h3', {}, `${owner.name}'s cubicle`),
    el('p', {}, `${st.icon} ${st.label} · ${where}${meetingNow() && st.inRoom ? ' (in the team meeting right now)' : ''}`),
    el('div', { class: 'snapshot-wrap' }, cv),
    el('p', { class: 'hint' }, things.length ? `On display: ${things.join(', ')}.` : 'Nothing on display yet.'),
    el('div', { class: 'row' }, visit),
  );
}

/** Clicking the TV: the weather in detail (and who's on the call during the meeting). */
function tvCard() {
  const w = weatherNow();
  const parts = [el('h3', {}, '📺 Weather')];
  if (meetingNow()) {
    const remote = callFaces().map((f) => f.name);
    parts.push(el('p', {}, `The Tuesday team meeting is on.${remote.length ? ` On the call from home: ${remote.join(', ')}.` : ' Nobody is calling in from home.'}`));
  }
  if (!state.settings.weather) {
    const go = el('button', { class: 'btn small primary' }, '⚙️ Open Settings');
    go.onclick = () => { closeModal(); openSettings(); };
    parts.push(el('p', {}, 'No city is set yet. Pick one in Settings and the TV will show its live weather.'), go);
  } else if (!w) {
    parts.push(el('p', {}, `Checking the weather in ${state.settings.weather.name}…`));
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
  if (item.dead) meta = `It ${pack.lossText || 'died'}. 😢`;
  else if (ready) meta = def.harvest.mode === 'once' ? `Ready to harvest! Sells for ${def.harvest.sell} 🍞` : `Ready! Collect ${def.harvest.name} for ${def.harvest.sell} 🍞`;
  else meta = `Growing: ${Math.min(item.progress, goal)} of ${goal} cared-for work days${item.harvests ? ` · harvested ${item.harvests}×` : ''}`;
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
        const b = el('button', { class: 'btn primary' }, `${def.harvest.mode === 'once' ? 'Harvest & sell' : `Collect ${def.harvest.name}`} (+${def.harvest.sell} 🍞)`);
        b.onclick = () => { const g = harvest(owner, slotIdx, uid); toast(`+${g} 🍞`); closePop(); };
        list.append(b);
      }
      choresFor(slot, item).forEach((c) => {
        const icon = c.id === '_weeds' ? el('span', {}, '🌿') : iconCanvas(pack.chores[c.id].icon);
        const btn = el('button', { class: 'btn small' + (c.due ? ' primary' : '') }, c.def.label);
        btn.disabled = !c.due;
        btn.onclick = () => {
          const s = doChore(owner, slotIdx, uid, c.id);
          if (s) toast(`✨ You found a spell: ${SPELLS[s].name} ${SPELLS[s].icon}`, 4000);
          itemCard({ ownerId, slotIdx, uid, x, y });
        };
        list.append(el('div', { class: 'line' }, icon, el('span', {}, c.def.label + (c.def.scope === 'zone' ? ' (whole land)' : ''), el('small', {}, choreLabel(c))), btn));
      });
    }
  } else {
    const me_ = me();
    const offensive = Object.entries(SPELLS).filter(([id, s]) => s.target === 'other' && me_.spells[id] > 0);
    if (item.dead) list.append(el('p', {}, 'Nothing to do here.'));
    else if (!offensive.length) list.append(el('p', { class: 'meta' }, 'You have no spells to cast. Do chores on your own farm to find some.'));
    offensive.forEach(([id, s]) => {
      const b = el('button', { class: 'btn small' }, 'Cast');
      b.onclick = () => { const msg = castSpell(me_, owner, id, slotIdx, uid); toast(msg, 4000); closePop(); };
      list.append(el('div', { class: 'line' }, el('span', { style: 'font-size:22px' }, s.icon), el('span', {}, `${s.name} ×${me_.spells[id]}`, el('small', {}, s.desc)), b));
    });
  }
  openPop(x, y, ...head, list);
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
  const cards = pack.items.map((it) => {
    const ok = inSeason(it);
    const b = el('button', { class: 'btn small primary' }, `Buy · ${it.cost} 🍞`);
    b.disabled = !ok || p.bread < it.cost || free < 0;
    b.onclick = () => {
      try { plant(p, slotIdx, it.id, cell); toast(`${pack.layout === 'plots' ? 'Planted' : 'Added'} a ${it.name.toLowerCase()}!`); closeModal(); } catch (e) { toast(e.message); }
    };
    const sells = it.harvest.mode === 'once' ? `Sells for ${it.harvest.sell} 🍞` : `${it.harvest.name} worth ${it.harvest.sell} 🍞 every ${it.harvest.every} day${it.harvest.every > 1 ? 's' : ''}`;
    return el('div', { class: 'cat-card' + (ok ? '' : ' off') },
      iconCanvas(it.sprites.ready, 56),
      el('b', {}, it.name),
      el('small', {}, `Ready in ${it.growDays} work day${it.growDays > 1 ? 's' : ''}`),
      el('small', {}, sells),
      it.seasons ? el('span', { class: 'seasons', title: it.seasons.map(seasonName).join(', ') }, it.seasons.map((id) => SEASONS.find((s) => s.id === id).icon).join(' ')) : null,
      ok ? null : el('small', {}, `Plant in ${it.seasons.map(seasonName).join(' or ')}`),
      b,
    );
  });
  const chores = Object.values(pack.chores).map((c) => `${c.label} every ${c.every === 1 ? 'day' : `${c.every} days`}`).join(', ');
  const where = free < 0 ? 'This land is full: harvest something to make room.' : cell !== null && cell !== undefined ? 'It goes in the spot you clicked.' : 'It goes in the next free spot.';
  const extra = [];
  if (!SLOTS[slotIdx].packId && !slot.items.length) {
    const swap = el('button', { class: 'btn small' }, 'Use this land for a different pack');
    swap.onclick = () => { clearWildcard(p, slotIdx); closeModal(); setView('farm', p.id, null); };
    extra.push(el('div', { class: 'row', style: 'margin-top:12px' }, swap));
  }
  openModal(
    el('h3', {}, `🛒 ${pack.catalogName || `${pack.name} catalog`}`),
    el('p', {}, `You have ${p.bread} 🍞. ${seasonal ? `It's ${sInfo.icon} ${sInfo.name.toLowerCase()} now, so only ${sInfo.name.toLowerCase()} crops can be planted. ` : ''}${where}`),
    el('p', { class: 'hint' }, `Chores: ${chores}. Work days only, weekends are free.`),
    el('div', { class: 'catalog-grid' }, ...cards),
    ...extra,
  );
}

function unlockCard({ slotIdx, x, y }) {
  const p = me();
  const def = SLOTS[slotIdx];
  const pack = def.packId && getPack(def.packId);
  const b = el('button', { class: 'btn primary' }, `Unlock for ${def.cost} 🍞`);
  b.disabled = p.bread < def.cost;
  b.onclick = () => {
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
  openModal(el('h3', {}, '✨ Your spells'), el('p', {}, 'Spells drop at random while you do chores. Cast them on other people\'s farms by visiting them and clicking one of their things. They only see "someone" did it.'), el('div', { class: 'pop', style: 'position:static;width:auto;box-shadow:none;border:0;padding:0;background:none' }, el('div', { class: 'list' }, ...rows)));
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

  // the office TV's weather
  const w = state.settings.weather;
  const city = el('input', { value: w ? w.name : '', placeholder: 'City, e.g. Chicago', maxlength: 60 });
  const unit = el('select', { 'aria-label': 'Temperature unit' }, el('option', { value: 'F' }, '°F'), el('option', { value: 'C' }, '°C'));
  unit.value = (w && w.unit) || 'F';
  const setCity = el('button', { class: 'btn small' }, 'Set city');
  setCity.onclick = async () => {
    const q = city.value.trim();
    if (!q) { state.settings.weather = null; save('weather'); watchWeather(null); toast('The TV weather is off.'); return; }
    setCity.disabled = true;
    try {
      const loc = await findCity(q);
      if (!loc) { toast("Couldn't find that city. Try adding the state or country."); return; }
      state.settings.weather = { ...loc, unit: unit.value };
      city.value = loc.name;
      save('weather');
      watchWeather(state.settings.weather);
      toast(`The TV now shows the weather in ${loc.name}.`);
    } catch (e) { toast(e.message || 'Could not reach the weather service.'); } finally { setCity.disabled = false; }
  };
  unit.onchange = () => { if (state.settings.weather) { state.settings.weather.unit = unit.value; save('weather'); watchWeather(state.settings.weather); } };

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
  skip.onclick = () => { state.settings.dayOffset = (state.settings.dayOffset || 0) + 1; settleAll(); save('day'); toast('It is now tomorrow (for testing).'); };
  const meet = el('button', { class: 'btn small', 'aria-pressed': String(!!state.settings.previewMeeting) }, state.settings.previewMeeting ? '📺 Stop the meeting preview' : '📺 Preview the Tuesday meeting');
  meet.onclick = () => { state.settings.previewMeeting = !state.settings.previewMeeting; save('meeting'); closeModal(); toast(state.settings.previewMeeting ? 'Meeting preview on. It normally happens every Tuesday at 8:50 AM.' : 'Meeting preview off.'); };
  const reset = el('button', { class: 'btn small danger' }, '🗑️ Start over');
  reset.onclick = () => { if (confirm('Delete your character, desk and farm in this browser?')) { resetAll(); loadPacks([]); closeModal(); start(); } };

  openModal(
    el('h3', {}, '⚙️ Settings'),
    el('section', {}, el('h4', {}, 'You'), ...youRow),
    el('section', {}, el('h4', {}, '📺 Office TV weather'), el('p', {}, 'The TV behind Ashley\'s desk shows live weather. Your browser gets it from open-meteo.com, which is free and needs no account.'), el('div', { class: 'row field' }, city, unit, setCity)),
    el('section', {}, el('h4', {}, 'Demo teammates'), el('label', { class: 'row' }, demo, 'Show demo teammates (Ashley, Parker and friends) while you try things out')),
    el('section', {}, el('h4', {}, 'Packs'), el('p', {}, 'Packs add new things to farm and new cubicle decorations. Paste a pack\'s JSON below. ', el('a', { href: REPO_DOCS, target: '_blank', rel: 'noopener' }, 'How to make a pack')), packList, el('div', { style: 'height:10px' }), ta, el('div', { class: 'row', style: 'margin-top:8px' }, add), errs),
    el('section', {}, el('h4', {}, 'Your save'), el('p', {}, 'Right now everything is saved in this browser only. Shared play comes next.'), el('div', { class: 'row' }, exp, imp)),
    el('section', {}, el('h4', {}, 'Testing'), el('div', { class: 'row' }, skip, meet, reset)),
  );
}

function profileMenu() {
  const r = $('#profile').getBoundingClientRect();
  const look = el('button', { class: 'btn small' }, '👕 Change my look');
  look.onclick = () => { closePop(); goWardrobe(); };
  const cube = el('button', { class: 'btn small' }, '🪴 Change my desk & decorations');
  cube.onclick = () => { closePop(); goCubicle(false); };
  const p = me();
  openPop(r.left - 310, r.bottom + 20, el('h4', {}, p.name), el('div', { class: 'meta' }, `${statusById(p.status).icon} ${statusById(p.status).label} · ${p.bread} 🍞`), el('div', { class: 'list' }, look, cube));
}

// ------------------------------------------------------------------ wiring
['#pop', '#modal', '#overlay', '#viewing', '#toasts', '#farm-tools'].forEach((sel) => shieldFromGame($(sel)));
$('#go-office').onclick = () => setView('office');
$('#go-farm').onclick = () => setView('farm', state.meId);
$('#go-settings').onclick = openSettings;
$('#profile').onclick = profileMenu;

const client = (x, y) => {
  const canvas = document.querySelector('#game canvas');
  const r = canvas.getBoundingClientRect();
  const s = r.width / 480;
  return [r.left + x * s, r.top + y * s];
};
bus.on('office:person', (id) => { const o = state.players[id]; if (!o) return; personCard(id, window.innerWidth / 2 - 150, 120); });
bus.on('office:cubicle', (deskId) => cubicleCard(deskId));
bus.on('office:tv', () => tvCard());
bus.on('farm:open', (d) => setView('farm', d.ownerId, d.slotIdx));
bus.on('farm:item', (d) => { const [x, y] = client(d.x, d.y); itemCard({ ...d, x, y }); });
bus.on('farm:cell', (d) => openCatalog(d.slotIdx, d.cell));
bus.on('farm:unlock', (d) => { const [x, y] = client(d.x, d.y); unlockCard({ ...d, x, y }); });
bus.on('farm:wild', (d) => { const [x, y] = client(d.x, d.y); wildCard({ ...d, x, y }); });

onChange(() => { if (!$('#screen-main').hidden) renderShell(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closePop(); closeModal(); } });
window.addEventListener('resize', () => setTimeout(positionFarmTools, 40));
// the real time, always showing in the top bar
const tickClock = () => {
  const now = new Date();
  $('#clock').textContent = `🕒 ${now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}${meetingNow() ? ' · 📺 Team meeting' : ''}`;
};
tickClock();
setInterval(tickClock, 1000);
// a new work day may start while the page is open
setInterval(() => { settleAll(); save('tick'); }, 60 * 1000);

start();
