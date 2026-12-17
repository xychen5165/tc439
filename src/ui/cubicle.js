// Screen 2, like the sketch: your cubicle space big on the left, and on the right
// everything you can put in it. The room map (to claim a desk) is one click away.
import { DESKS, ROOM_W, ROOM_H, drawRoomBG, drawRoomFG, slotAnchors } from '../room.js';
import { save, deskOwner } from '../state.js';
import { allDecorations } from '../packs.js';
import { spriteCanvas, makeCanvas } from '../pixel.js';
import { renderPose, FRAMES } from '../character.js';
import { $, el, toast, canvasFrom } from './dom.js';

const SLOT_NAMES = { desk1: 'On the desk (left)', desk2: 'On the desk (right)', wall: 'On the wall / panel', floor: 'On the floor' };

export function deskBox(d) {
  if (d.kind === 'open') return { x: d.x - 4, y: d.y - 16, w: d.w + 8, h: 66 };
  if (d.kind === 'tall') return { x: d.x - 4, y: d.y - 8, w: 50, h: d.h + 20 };
  if (d.kind === 'cubeTop') return { x: d.x0, y: 30, w: 58, h: 96 };
  return { x: d.x0, y: 168, w: 58, h: 110 };
}

let me, onDone, mode = 'pick';

function decorOf(id) {
  const o = id === me.deskId ? me : deskOwner(id);
  return o ? o.decor : null;
}

/** The whole room with everyone sitting at their desks: background, people, then foreground. */
function drawRoomWithPeople(ctx) {
  drawRoomBG(ctx, decorOf);
  DESKS.forEach((d) => {
    const o = d.id === me.deskId ? me : deskOwner(d.id);
    if (!o) return;
    const pose = renderPose(o.look, d.seat.view, 'down', 0);
    ctx.save();
    if (d.seat.flip) { ctx.translate(d.seat.x * 2, 0); ctx.scale(-1, 1); }
    ctx.drawImage(pose, Math.round(d.seat.x - 9), d.seat.y - 26);
    ctx.restore();
  });
  drawRoomFG(ctx, decorOf);
}

/**
 * A close-up of someone's cubicle as it is right now, for visiting it from the office.
 * placed: where everyone is (placePeople() from the office), so you see what they're doing.
 */
export function drawCubicleSnapshot(canvas, deskId, placed, ownerDecor) {
  const d = DESKS.find((x) => x.id === deskId);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#2b2131'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!d) return;
  const full = makeCanvas(ROOM_W, ROOM_H);
  const f = full.getContext('2d');
  const decor = (id) => (id === deskId ? ownerDecor : (deskOwner(id) || {}).decor);
  drawRoomBG(f, decor);
  const b = deskBox(d);
  placed.filter((pp) => pp.x >= b.x - 10 && pp.x <= b.x + b.w + 10 && pp.y >= b.y && pp.y <= b.y + b.h + 30).forEach((pp) => {
    const fr = FRAMES.find(([name]) => name === pp.pose) || FRAMES[0];
    const pose = renderPose(pp.p.look, fr[1], fr[2], 0);
    f.save();
    if (pp.flip) { f.translate(pp.x * 2, 0); f.scale(-1, 1); }
    f.drawImage(pose, Math.round(pp.x - 9), pp.y - 26);
    f.restore();
  });
  drawRoomFG(f, decor);
  const s = Math.max(1, Math.floor(Math.min(canvas.width / b.w, canvas.height / b.h)));
  const w = b.w * s, h = b.h * s;
  ctx.drawImage(full, b.x, b.y, b.w, b.h, Math.floor((canvas.width - w) / 2), Math.floor((canvas.height - h) / 2), w, h);
}

function drawMap() {
  const c = $('#c-map');
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawRoomWithPeople(ctx);
  DESKS.forEach((d) => {
    const b = deskBox(d);
    const owner = deskOwner(d.id);
    const mine = d.id === me.deskId;
    const free = !owner || owner.id === me.id;
    ctx.lineWidth = 2;
    ctx.strokeStyle = mine ? '#f2c744' : free ? '#5fdc6a' : 'rgba(226,87,76,0.8)';
    ctx.setLineDash(mine ? [] : [4, 3]);
    ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    ctx.setLineDash([]);
    ctx.font = '8px "Pixelify Sans", monospace';
    const label = mine ? 'You' : owner ? owner.name : 'Free';
    const tw = ctx.measureText(label).width + 6;
    ctx.fillStyle = mine ? '#f2c744' : free ? '#5fdc6a' : '#e2574c';
    ctx.fillRect(b.x + 2, b.y + 2, tw, 11);
    ctx.fillStyle = '#2b2131';
    ctx.fillText(label, b.x + 5, b.y + 10);
  });
}

function drawZoom() {
  const z = $('#c-zoom');
  const ctx = z.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#2b2131'; ctx.fillRect(0, 0, z.width, z.height);
  const d = DESKS.find((x) => x.id === me.deskId);
  if (!d) return;
  const full = makeCanvas(ROOM_W, ROOM_H);
  drawRoomWithPeople(full.getContext('2d'));
  const b = deskBox(d);
  const s = Math.max(1, Math.floor(Math.min(z.width / b.w, z.height / b.h))); // whole-pixel zoom stays crisp
  const w = b.w * s, h = b.h * s, ox = Math.floor((z.width - w) / 2), oy = Math.floor((z.height - h) / 2);
  ctx.drawImage(full, b.x, b.y, b.w, b.h, ox, oy, w, h);
  // number the empty slots so the list on the right makes sense
  const a = slotAnchors(d);
  ctx.font = '14px "Pixelify Sans", monospace';
  Object.entries(a).forEach(([k, [x, y]], i) => {
    if (me.decor[k]) return;
    const sx = ox + (x - b.x) * s, sy = oy + (y - b.y) * s;
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(sx - 9, sy - 18, 18, 18);
    ctx.fillStyle = '#2b2131'; ctx.fillText(String(i + 1), sx - 4, sy - 4);
  });
}

function drawSlots() {
  const box = $('#c-slots');
  box.innerHTML = '';
  $('#c-coins').textContent = me.bread;
  if (!me.deskId) { box.append(el('p', { class: 'hint' }, 'Pick a free desk on the map first. Then you can decorate it here.')); return; }
  const decos = allDecorations();
  Object.keys(SLOT_NAMES).forEach((slot, i) => {
    const kind = slot.startsWith('desk') ? 'desk' : slot;
    const row = el('div', { class: 'deco-row' });
    const none = el('button', { class: 'deco', 'aria-pressed': String(!me.decor[slot]) }, el('canvas', { width: 12, height: 12 }), 'Nothing', el('span', { class: 'price' }, ' '));
    none.onclick = () => { me.decor[slot] = null; commit(); };
    row.append(none);
    decos.filter((d) => d.slot === kind).forEach((d) => {
      const owned = d.cost === 0 || me.ownedDecor.includes(d.ref);
      const c = canvasFrom(spriteCanvas(d.sprite), 14, 14);
      const b = el('button', { class: 'deco', 'aria-pressed': String(me.decor[slot] === d.ref), title: `${d.name} · from ${d.packName}` }, c, d.name.length > 12 ? d.name.slice(0, 11) + '…' : d.name, el('span', { class: 'price' }, owned ? 'owned' : `${d.cost} 🍞`));
      b.onclick = () => {
        if (!owned) {
          if (me.bread < d.cost) { toast(`You need ${d.cost} bread. Earn more on your farm!`); return; }
          me.bread -= d.cost; me.ownedDecor.push(d.ref); toast(`Bought ${d.name} for ${d.cost} 🍞`);
        }
        me.decor[slot] = d.ref; commit();
      };
      row.append(b);
    });
    box.append(el('div', { class: 'slot' }, el('p', { class: 'sub' }, `${i + 1}. ${SLOT_NAMES[slot]}`), row));
  });
}

function showMode() {
  const d = DESKS.find((x) => x.id === me.deskId);
  if (!d) mode = 'pick';
  $('#c-map').hidden = mode !== 'pick';
  $('#c-zoom').hidden = mode === 'pick';
  $('#c-left-title').textContent = mode === 'pick' ? 'Pick your desk' : 'Your cubicle space';
  $('#c-hint').textContent = mode === 'pick' ? 'Green desks are free. Click one to claim it.' : d.label;
  $('#c-switch').hidden = !d;
  $('#c-switch').textContent = mode === 'pick' ? 'Back to my cubicle' : 'Change desk';
  $('#c-title').textContent = 'Design your own cubicle space';
}

function commit() { save('decor'); if (mode === 'pick') drawMap(); else drawZoom(); drawSlots(); }

export function openCubicle(player, done) {
  me = player; onDone = done;
  mode = me.deskId ? 'design' : 'pick';
  const map = $('#c-map');
  map.onclick = (e) => {
    const r = map.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * ROOM_W, y = ((e.clientY - r.top) / r.height) * ROOM_H;
    const d = DESKS.find((dd) => { const b = deskBox(dd); return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; });
    if (!d) return;
    const owner = deskOwner(d.id);
    if (owner && owner.id !== me.id) { toast(`That's ${owner.name}'s desk.`); return; }
    me.deskId = d.id;
    mode = 'design';
    showMode();
    commit();
  };
  $('#c-switch').onclick = () => { mode = mode === 'pick' ? 'design' : 'pick'; showMode(); commit(); };
  $('#c-done').onclick = () => {
    if (!me.deskId) { toast('Click a free desk on the map first.'); return; }
    onDone();
  };
  showMode();
  // fonts may still be loading the first time
  document.fonts && document.fonts.ready.then(() => commit());
  commit();
}
