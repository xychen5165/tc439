// Screen 2, like the sketch: your cubicle big on the left, and on the right everything
// you can put in it. The cubicle is shown as you see it from your chair; drag things to
// move them. New players first pick a desk on the room map, and that choice is for good.
import { DESKS, ROOM_W, ROOM_H, CUBE_W, PARKER_CUBE, HALL, BOT_DESK_Y, drawRoomBG, drawRoomFG, carpet, skyOf } from '../room.js';
import { weatherNow } from '../weather.js';
import { save, deskOwner, uid } from '../state.js';
import { allDecorations, MAT_ROWS } from '../packs.js';
import { decoDef, decoCanvas, drawDeskView, DV, clampSpot, itemBox, freeSpot } from '../decor.js';
import { makeCanvas, spriteCanvas } from '../pixel.js';
import { renderPose } from '../character.js';
import { $, el, toast, canvasFrom, confirmBox } from './dom.js';

export const INVENT_COST = 20; // making your own decoration
const SCALE = 3; // the close-up is drawn 3x
const TABS = [['desk', '🖥️ Desk'], ['wall', '🖼️ Wall'], ['floor', '🟫 Mats'], ['invent', '✏️ Invent'], ['mine', '📦 My stuff']];
const WHERE = { desk: 'on your desk', wall: 'on your cubicle wall', floor: 'on the floor (mats only)' };

/** The clickable box around each desk on the room map. */
export function deskBox(d) {
  if (d.kind === 'open') return { x: d.x - 2, y: 186, w: d.w + 4, h: 72 };
  if (d.kind === 'tall') return { x: PARKER_CUBE.x0, y: 44, w: PARKER_CUBE.x1 - PARKER_CUBE.x0, h: PARKER_CUBE.y1 + 10 - 44 };
  if (d.kind === 'cubeTop') return { x: d.x0, y: 44, w: CUBE_W - 2, h: HALL.y - 46 };
  return { x: d.x0, y: BOT_DESK_Y - 18, w: CUBE_W - 2, h: ROOM_H - 10 - (BOT_DESK_Y - 18) };
}

let me, onDone, mode = 'pick', tab = 'desk', selected = null, drag = null;

// ---------------------------------------------------------------- undo, cancel, save
// Everything you change while decorating (moving, buying, putting away, inventing) can be
// undone one step at a time, or all at once with Cancel (bread spent here comes back too).
let opened = null, history = [];
const snapshot = () => structuredClone({ decor: me.decor, bread: me.bread, freePicks: me.freePicks, customDecor: me.customDecor || [] });
function restore(s) { const c = structuredClone(s); me.decor = c.decor; me.bread = c.bread; me.freePicks = c.freePicks; me.customDecor = c.customDecor; }
/** Call just before changing something, so Undo can bring it back. */
function checkpoint(s = snapshot()) { history.push(s); if (history.length > 100) history.shift(); }
function undo() {
  if (!history.length) return;
  restore(history.pop());
  selected = null;
  save('decor'); commit();
}

const ownerOf = (id) => (id === me.deskId ? me : deskOwner(id));
const decorOf = (id) => { const o = ownerOf(id); return o ? o.decor : []; };

/** The whole room with everyone sitting at their desks: background, people, then foreground. */
function drawRoomWithPeople(ctx) {
  drawRoomBG(ctx, decorOf, skyOf(weatherNow()));
  DESKS.forEach((d) => {
    const o = ownerOf(d.id);
    if (!o) return;
    const pose = renderPose(o.look, d.seat.view, 'down', 0);
    ctx.save();
    if (d.seat.flip) { ctx.translate(d.seat.x * 2, 0); ctx.scale(-1, 1); }
    ctx.drawImage(pose, Math.round(d.seat.x - 9), d.seat.y - 26);
    ctx.restore();
  });
  drawRoomFG(ctx, decorOf);
}

/** Someone's cubicle as seen from their chair, for visiting it from the office. */
export function drawCubicleSnapshot(canvas, owner) {
  const v = makeCanvas(DV.w, DV.h);
  drawDeskView(v.getContext('2d'), owner.decor, carpet);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(v, 0, 0, DV.w, DV.h, 0, 0, canvas.width, canvas.height);
}

// ---------------------------------------------------------------- picking a desk
const MAP_SCALE = 4; // the map is drawn 4x so the name tags are drawn sharp, not stretched

function drawMap() {
  const c = $('#c-map');
  if (c.width !== ROOM_W * MAP_SCALE) { c.width = ROOM_W * MAP_SCALE; c.height = ROOM_H * MAP_SCALE; }
  const room = makeCanvas(ROOM_W, ROOM_H);
  drawRoomWithPeople(room.getContext('2d'));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(room, 0, 0, c.width, c.height);
  const S = MAP_SCALE;
  DESKS.forEach((d) => {
    const b = deskBox(d);
    const owner = deskOwner(d.id);
    const free = !owner;
    ctx.lineWidth = 2 * S;
    ctx.strokeStyle = free ? '#5fdc6a' : 'rgba(226,87,76,0.8)';
    ctx.setLineDash([4 * S, 3 * S]);
    ctx.strokeRect((b.x + 1) * S, (b.y + 1) * S, (b.w - 2) * S, (b.h - 2) * S);
    ctx.setLineDash([]);
    ctx.font = `600 ${8 * S}px "Pixelify Sans", monospace`;
    const label = owner ? owner.name : 'Free';
    const tw = ctx.measureText(label).width + 6 * S;
    ctx.fillStyle = free ? '#5fdc6a' : '#e2574c';
    ctx.fillRect((b.x + 2) * S, (b.y + 2) * S, tw, 11 * S);
    ctx.fillStyle = '#2b2131';
    ctx.fillText(label, (b.x + 5) * S, (b.y + 10) * S);
  });
}

async function claim(d) {
  const owner = deskOwner(d.id);
  if (owner) { toast(`That's ${owner.name}'s desk.`); return; }
  const ok = await confirmBox({
    title: `Make this your desk?`,
    body: `${d.label}. Once you choose a desk it's yours for good. Only an admin can move you to a different one.`,
    yes: "Yes, it's mine", no: 'Let me look again',
  });
  if (!ok) return;
  me.deskId = d.id;
  mode = 'design';
  save('desk');
  showMode();
  commit();
}

// ---------------------------------------------------------------- the close-up
const placed = () => me.decor.filter((it) => it.placed !== false && decoDef(it.ref));
const ORDER = { wall: 0, desk: 1, floor: 2 };
/** The items in the order they're drawn, so the last one is on top. */
const drawOrder = () => placed().map((it) => ({ it, def: decoDef(it.ref) })).sort((a, b) => ORDER[a.def.slot] - ORDER[b.def.slot] || a.it.y - b.it.y);

function drawView() {
  const c = $('#c-view');
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const v = makeCanvas(DV.w, DV.h);
  drawDeskView(v.getContext('2d'), me.decor, carpet);
  ctx.drawImage(v, 0, 0, DV.w, DV.h, 0, 0, c.width, c.height);
  const sel = selected && placed().find((it) => it.uid === selected);
  if (sel) {
    const b = itemBox(decoDef(sel.ref), sel);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#f2c744';
    ctx.setLineDash([8, 5]);
    ctx.strokeRect(b.x * SCALE - 4, b.y * SCALE - 4, b.w * SCALE + 8, b.h * SCALE + 8);
    ctx.setLineDash([]);
  }
  $('#c-putaway').hidden = !sel;
  $('#c-hint').textContent = !placed().length
    ? (me.freePicks > 0 ? `Your cubicle is empty. Pick something on the right: your first ${me.freePicks === 1 ? 'one is' : `${me.freePicks} are`} free!` : 'Your cubicle is empty. Buy something on the right.')
    : sel ? `${decoDef(sel.ref).name}: drag it anywhere ${WHERE[decoDef(sel.ref).slot]}, or put it away.` : 'Drag things to move them. Click one to select it.';
}

function viewPoint(e) {
  const c = $('#c-view');
  const r = c.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * DV.w, ((e.clientY - r.top) / r.height) * DV.h];
}
function hitTest(x, y) {
  return drawOrder().reverse().find(({ it, def }) => { const b = itemBox(def, it); return x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h; });
}

function wireView() {
  const c = $('#c-view');
  c.onpointerdown = (e) => {
    const [x, y] = viewPoint(e);
    const hit = hitTest(x, y);
    selected = hit ? hit.it.uid : null;
    if (hit) { drag = { dx: hit.it.x - x, dy: hit.it.y - y, it: hit.it, def: hit.def, before: snapshot(), x0: hit.it.x, y0: hit.it.y }; c.setPointerCapture(e.pointerId); }
    drawView();
  };
  c.onpointermove = (e) => {
    const [x, y] = viewPoint(e);
    if (!drag) { c.style.cursor = hitTest(x, y) ? 'grab' : 'default'; return; }
    c.style.cursor = 'grabbing';
    const s = clampSpot(drag.def, x + drag.dx, y + drag.dy);
    drag.it.x = s.x; drag.it.y = s.y;
    drawView();
  };
  c.onpointerup = () => {
    if (!drag) return;
    if (drag.it.x !== drag.x0 || drag.it.y !== drag.y0) checkpoint(drag.before); // it moved: undoable
    drag = null; save('decor'); commit();
  };
  $('#c-putaway').onclick = () => {
    const it = me.decor.find((d) => d.uid === selected);
    if (!it) return;
    checkpoint();
    it.placed = false;
    selected = null;
    toast(`${decoDef(it.ref).name} is in My stuff now.`);
    save('decor'); commit();
  };
}

// ---------------------------------------------------------------- buying
const priceText = (cost) => (me.freePicks > 0 ? 'Free pick' : `${cost} 🍞`);

async function buy(def) {
  const free = me.freePicks > 0;
  if (!free && me.bread < def.cost) { toast(`You need ${def.cost - me.bread} more bread. Earn it on your farm!`); return; }
  const ok = await confirmBox({
    icon: canvasFrom(decoCanvas(def), 40, 40),
    title: free ? `Use a free pick on the ${def.name.toLowerCase()}?` : `Buy the ${def.name.toLowerCase()} for ${def.cost} 🍞?`,
    body: `${free ? `You have ${me.freePicks} free pick${me.freePicks === 1 ? '' : 's'} left.` : `You'll have ${me.bread - def.cost} 🍞 left.`} It goes ${WHERE[def.slot]}, and you can move it or put it away any time. Undo or Cancel takes it back (and refunds it) until you save.`,
    yes: free ? 'Yes, use a free pick' : 'Yes, buy it', no: 'No, not now',
  });
  if (!ok) return;
  checkpoint();
  if (free) me.freePicks -= 1; else me.bread -= def.cost;
  const it = { uid: uid(), ref: def.ref, ...freeSpot(def, me.decor), placed: true };
  me.decor.push(it);
  selected = it.uid;
  toast(free ? `${def.name} is yours, free!` : `Bought the ${def.name.toLowerCase()} for ${def.cost} 🍞`);
  save('decor'); commit();
}

function shopTab(slot) {
  const grid = el('div', { class: 'shop-grid' });
  allDecorations().filter((d) => d.slot === slot).sort((a, b) => a.cost - b.cost).forEach((d) => {
    const have = me.decor.filter((it) => it.ref === d.ref).length;
    const b = el('button', { class: 'btn small primary' }, 'Buy');
    b.disabled = me.freePicks <= 0 && me.bread < d.cost;
    b.onclick = () => buy(d);
    grid.append(el('div', { class: 'shop-card' },
      canvasFrom(decoCanvas(d), 26, 26),
      el('b', {}, d.name), el('small', {}, d.packName),
      el('span', { class: 'price' }, priceText(d.cost) + (have ? ` · you have ${have}` : '')), b));
  });
  return [el('p', { class: 'hint' }, `Things that go ${WHERE[slot]}. Buying asks you first.`), grid];
}

function mineTab() {
  if (!me.decor.length) return [el('p', { class: 'hint' }, 'Nothing yet. Things you buy or invent show up here.')];
  const list = el('div', { class: 'mine-list' });
  me.decor.forEach((it) => {
    const def = decoDef(it.ref);
    if (!def) return;
    const out = it.placed !== false;
    const b = el('button', { class: 'btn small' }, out ? '📦 Put away' : '✨ Put out');
    b.onclick = () => {
      checkpoint();
      if (out) { it.placed = false; if (selected === it.uid) selected = null; }
      else { Object.assign(it, freeSpot(def, me.decor), { placed: true }); selected = it.uid; }
      save('decor'); commit();
    };
    list.append(el('div', { class: 'line' }, canvasFrom(decoCanvas(def), 26, 26), el('span', {}, el('b', {}, def.name), el('small', {}, out ? `On display, ${WHERE[def.slot]}` : 'Put away')), b));
  });
  return [list];
}

// ---------------------------------------------------------------- inventing your own
const N = 20; // the painting grid is 20 x 20
const INK = ['#2c2230', '#59606e', '#9aa4ad', '#f4efe4', '#ffffff', '#e2574c', '#f29c38', '#f5cf3f', '#fff3b0', '#6dbb5c', '#3f8a45', '#7fc8e8', '#3b6ea8', '#1f3f8a', '#7a62c9', '#e581b4', '#9b6a45', '#6b4129', '#c46a46', '#f6caa4'];
const TEMPLATES = {
  blank: { name: 'Blank', slot: 'desk', draw: () => {} },
  painting: { name: 'Painting', slot: 'wall', draw: (s) => { box(s, 1, 3, 18, 14, '#9b6a45'); box(s, 2, 4, 16, 12, '#7a4f30'); fill(s, 3, 5, 14, 10, '#f4efe4'); } },
  poster: { name: 'Poster', slot: 'wall', draw: (s) => { fill(s, 4, 1, 12, 18, '#fbfbf8'); fill(s, 4, 18, 12, 1, '#d8d3c8'); s(9, 1, '#e2574c'); s(10, 1, '#e2574c'); } },
  mug: { name: 'Mug', slot: 'desk', draw: (s) => { fill(s, 4, 8, 10, 11, '#f4efe4'); fill(s, 4, 8, 10, 1, '#ffffff'); fill(s, 5, 9, 8, 1, '#6b4129'); fill(s, 4, 18, 10, 1, '#d8d0c2'); [[14, 10], [15, 10], [16, 11], [16, 12], [16, 13], [15, 14], [14, 14]].forEach(([x, y]) => s(x, y, '#f4efe4')); } },
  pot: { name: 'Plant pot', slot: 'desk', draw: (s) => { fill(s, 5, 12, 10, 1, '#6b4a30'); fill(s, 4, 13, 12, 2, '#c46a46'); fill(s, 5, 15, 10, 3, '#c46a46'); fill(s, 6, 18, 8, 1, '#9c4e34'); } },
  figure: { name: 'Figure stand', slot: 'desk', draw: (s) => { fill(s, 5, 17, 10, 2, '#59606e'); fill(s, 5, 17, 10, 1, '#9aa4ad'); } },
  rug: { name: 'Rug', slot: 'floor', draw: (s) => { for (let y = 12; y < 20; y++) { const w = Math.round(Math.sqrt(1 - ((y - 15.5) / 4.2) ** 2) * 10); fill(s, 10 - w, y, w * 2, 1, '#e581b4'); } } },
};
function fill(s, x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) s(x + i, y + j, c); }
function box(s, x, y, w, h, c) { fill(s, x, y, w, 1, c); fill(s, x, y + h - 1, w, 1, c); fill(s, x, y, 1, h, c); fill(s, x + w - 1, y, 1, h, c); }

let paint = null;
function newPaint(tpl = 'painting') {
  const grid = new Array(N * N).fill(null);
  TEMPLATES[tpl].draw((x, y, c) => { if (x >= 0 && y >= 0 && x < N && y < N) grid[y * N + x] = c; });
  paint = { grid, color: '#3b6ea8', name: paint ? paint.name : '', slot: TEMPLATES[tpl].slot, tpl };
}

/** Turn the painting into a sprite: trimmed to what's painted, one letter per colour. */
function paintToSprite() {
  let x0 = N, y0 = N, x1 = -1, y1 = -1;
  paint.grid.forEach((c, i) => { if (!c) return; const x = i % N, y = Math.floor(i / N); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
  if (x1 < 0) return null;
  const keys = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const palette = {}, byColor = {};
  const rows = [];
  for (let y = y0; y <= y1; y++) {
    let row = '';
    for (let x = x0; x <= x1; x++) {
      const c = paint.grid[y * N + x];
      if (!c) { row += '.'; continue; }
      if (!byColor[c]) { const k = keys[Object.keys(palette).length]; if (!k) return null; byColor[c] = k; palette[k] = c; }
      row += byColor[c];
    }
    rows.push(row);
  }
  return { palette, rows };
}

function inventTab() {
  if (!paint) newPaint();
  const cv = el('canvas', { class: 'invent-grid', width: N * 12, height: N * 12 });
  const draw = () => {
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if ((x + y) % 2) { ctx.fillStyle = '#f1ece2'; ctx.fillRect(x * 12, y * 12, 12, 12); }
    paint.grid.forEach((c, i) => { if (c) { ctx.fillStyle = c; ctx.fillRect((i % N) * 12, Math.floor(i / N) * 12, 12, 12); } });
    preview.innerHTML = '';
    const sp = paintToSprite();
    if (sp) preview.append(canvasFrom(spriteCanvas(sp), 24, 24));
  };
  const preview = el('div', { class: 'invent-preview' });
  let down = false;
  const at = (e) => {
    const r = cv.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * N), y = Math.floor(((e.clientY - r.top) / r.height) * N);
    if (x < 0 || y < 0 || x >= N || y >= N) return;
    paint.grid[y * N + x] = paint.color === 'erase' ? null : paint.color;
    draw();
  };
  cv.onpointerdown = (e) => { down = true; cv.setPointerCapture(e.pointerId); at(e); };
  cv.onpointermove = (e) => down && at(e);
  cv.onpointerup = () => { down = false; };

  const pal = el('div', { class: 'swatches' });
  const drawPal = () => {
    pal.innerHTML = '';
    INK.forEach((c) => {
      const b = el('button', { class: 'swatch', style: `background:${c}`, 'aria-pressed': String(paint.color === c), title: c });
      b.onclick = () => { paint.color = c; drawPal(); };
      pal.append(b);
    });
    const pick = el('input', { type: 'color', value: paint.color === 'erase' ? '#000000' : paint.color, title: 'Any colour' });
    pick.oninput = () => { paint.color = pick.value; };
    const er = el('button', { class: 'btn small', 'aria-pressed': String(paint.color === 'erase') }, '🧽 Eraser');
    er.onclick = () => { paint.color = 'erase'; drawPal(); };
    pal.append(pick, er);
  };
  drawPal();

  const tpls = el('div', { class: 'row' }, el('span', { class: 'sub' }, 'Start from:'));
  Object.entries(TEMPLATES).forEach(([id, t]) => {
    const b = el('button', { class: 'btn small', 'aria-pressed': String(paint.tpl === id) }, t.name);
    b.onclick = () => { newPaint(id); renderShop(); };
    tpls.append(b);
  });
  const name = el('input', { value: paint.name, maxlength: 24, placeholder: 'Name it, e.g. My Van Gogh' });
  name.oninput = () => { paint.name = name.value; };
  const where = el('select', { 'aria-label': 'Where it goes' }, ...['wall', 'desk', 'floor'].map((s) => el('option', { value: s }, `Goes ${WHERE[s]}`)));
  where.value = paint.slot;
  where.onchange = () => { paint.slot = where.value; };
  const make = el('button', { class: 'btn primary' }, `Make it · ${priceText(INVENT_COST)}`);
  make.onclick = async () => {
    const sprite = paintToSprite();
    const nm = paint.name.trim();
    if (!nm) { toast('Give it a name first.'); name.focus(); return; }
    if (!sprite || paint.grid.filter(Boolean).length < 4) { toast('Paint a little more first.'); return; }
    if (paint.slot === 'floor' && sprite.rows.length > MAT_ROWS) { toast(`Only mats go on the floor: keep it flat, at most ${MAT_ROWS} squares tall. Or put it on your desk.`); return; }
    const free = me.freePicks > 0;
    if (!free && me.bread < INVENT_COST) { toast(`Making your own costs ${INVENT_COST} 🍞.`); return; }
    const ok = await confirmBox({
      icon: canvasFrom(spriteCanvas(sprite), 40, 40),
      title: free ? `Use a free pick to make "${nm}"?` : `Make "${nm}" for ${INVENT_COST} 🍞?`,
      body: `It goes ${WHERE[paint.slot]}. Everyone who visits your cubicle will see it. Undo or Cancel takes it back (and refunds it) until you save.`,
      yes: 'Yes, make it', no: 'Keep painting',
    });
    if (!ok) return;
    checkpoint();
    if (free) me.freePicks -= 1; else me.bread -= INVENT_COST;
    const id = 'c' + uid();
    me.customDecor = me.customDecor || [];
    me.customDecor.push({ id, name: nm, slot: paint.slot, cost: INVENT_COST, sprite });
    const def = decoDef(`custom:${me.id}:${id}`);
    const it = { uid: uid(), ref: def.ref, ...freeSpot(def, me.decor), placed: true };
    me.decor.push(it);
    selected = it.uid;
    paint = null;
    toast(`${nm} is up in your cubicle!`);
    save('decor'); commit();
  };
  draw();
  return [
    el('p', { class: 'hint' }, 'Paint your own thing: a Van Gogh, a family photo, a mug from home. Pick a starting shape, then paint over it.'),
    tpls,
    el('div', { class: 'invent' }, cv, el('div', { class: 'invent-side' }, el('span', { class: 'sub' }, 'Colour'), pal, el('span', { class: 'sub' }, 'Looks like'), preview, (() => { const clr = el('button', { class: 'btn small danger' }, 'Clear'); clr.onclick = () => { paint.grid.fill(null); draw(); }; return clr; })())),
    el('div', { class: 'row field' }, name, where),
    el('div', { class: 'row' }, make),
  ];
}

// ---------------------------------------------------------------- the panel on the right
function renderShop() {
  $('#c-coins').textContent = me.bread;
  $('#c-free').textContent = me.freePicks > 0 ? `· ${me.freePicks} free pick${me.freePicks === 1 ? '' : 's'} left` : '';
  const nav = $('#c-tabs');
  const box = $('#c-shop');
  nav.innerHTML = ''; box.innerHTML = '';
  if (!me.deskId) {
    box.append(el('p', { class: 'hint' }, 'Pick your desk on the map first. Then you can decorate it here.'));
    return;
  }
  TABS.forEach(([id, label]) => {
    const b = el('button', { class: 'btn small', 'aria-pressed': String(tab === id) }, id === 'mine' ? `${label} (${me.decor.length})` : label);
    b.onclick = () => { tab = id; renderShop(); };
    nav.append(b);
  });
  const parts = tab === 'mine' ? mineTab() : tab === 'invent' ? inventTab() : shopTab(tab);
  box.append(...parts);
}

function showMode() {
  const d = DESKS.find((x) => x.id === me.deskId);
  if (!d) mode = 'pick';
  $('#c-map').hidden = mode !== 'pick';
  $('#c-view').hidden = mode === 'pick';
  $('#c-left-title').textContent = mode === 'pick' ? 'Pick your desk' : 'Your cubicle space';
  $('#c-desk-note').textContent = d ? `📍 ${d.label} · yours for good (only an admin can move you)` : '⚠️ Choose carefully: once you pick a desk it stays yours.';
  if (mode === 'pick') $('#c-hint').textContent = 'Green desks are free. Click one to claim it.';
  $('#c-title').textContent = 'Design your own cubicle space';
}

function commit() {
  if (mode === 'pick') drawMap(); else drawView();
  renderShop();
  $('#c-undo').disabled = !history.length;
  $('#c-undo').hidden = mode === 'pick';
}

export function openCubicle(player, done) {
  me = player; onDone = done;
  me.decor = Array.isArray(me.decor) ? me.decor : [];
  mode = me.deskId ? 'design' : 'pick';
  selected = null; drag = null;
  opened = snapshot(); history = []; // Cancel goes back to how it was right now
  $('#c-undo').onclick = undo;
  $('#c-cancel').onclick = async () => {
    if (history.length) {
      const ok = await confirmBox({ title: 'Discard your changes?', body: 'Your cubicle goes back to how it was when you opened it. Bread spent here comes back.', yes: 'Discard changes', no: 'Keep editing' });
      if (!ok) return;
    }
    restore(opened); history = []; selected = null;
    save('decor');
    onDone();
  };
  const map = $('#c-map');
  map.onclick = (e) => {
    const r = map.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * ROOM_W, y = ((e.clientY - r.top) / r.height) * ROOM_H;
    const d = DESKS.find((dd) => { const b = deskBox(dd); return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; });
    if (d) claim(d);
  };
  wireView();
  $('#c-done').onclick = () => {
    if (!me.deskId) { toast('Click a free desk on the map first.'); return; }
    history = []; // saved: these changes are for keeps
    save('decor');
    onDone();
  };
  showMode();
  // fonts may still be loading the first time
  document.fonts && document.fonts.ready.then(() => commit());
  commit();
}
