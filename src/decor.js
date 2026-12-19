// Cubicle decorations: where they can go, how they look up close and on the office map.
//
// Up close, a cubicle is drawn as seen from your chair (the "desk view", 200 x 130 pixels):
// the oatmeal cubicle wall, your desk with its monitor and keyboard, and the carpet below.
// Each decoration a player owns is { uid, ref, x, y, placed }: (x, y) is where its
// bottom-centre sits in the desk view, so things can be moved around freely. Wall things
// stay on the wall, desk things on the desk and floor things on the floor.
// On the office map the close-up is laid over the desk: everything shows where it sits up
// close, shrunk to the map's size.
import { getDecoration, MAT_ROWS } from './packs.js';
import { DESK_W, TOP_DESK_Y, BOT_DESK_Y, CUBE_IN, BOT_IN } from './room.js'; // read only when drawing, so the import cycle is fine
import { state } from './state.js';
import { spriteCanvas, makeCanvas, outlined, readPixels, rect, px, rng, shade } from './pixel.js';

export const DV = { w: 200, h: 130 };
// the band each kind of decoration can stand in (bottom of the item), in desk-view pixels
export const BANDS = { wall: { x0: 6, x1: 194, y0: 14, y1: 66 }, desk: { x0: 6, x1: 194, y0: 80, y1: 100 }, floor: { x0: 6, x1: 194, y0: 116, y1: 129 } };

// ---------------------------------------------------------------- what a decoration is
/** A decoration from a pack ("pack/id") or one a player invented ("custom:playerId:id"). */
export function decoDef(ref) {
  if (!ref) return null;
  if (ref.startsWith('custom:')) {
    const [, owner, id] = ref.split(':');
    const p = state.players[owner];
    const d = p && (p.customDecor || []).find((c) => c.id === id);
    if (!d) return null;
    // only mats go on the floor: anything taller someone made for the floor sits on their desk
    const slot = d.slot === 'floor' && d.sprite && d.sprite.rows.length > MAT_ROWS ? 'desk' : d.slot;
    return { ...d, slot, ref, custom: true, cost: d.cost || 0, packName: `Made by ${p.name}` };
  }
  return getDecoration(ref);
}

const big = new Map(), small = new Map();
const keyOf = (def) => def.ref + ':' + def.sprite.rows.join('|').length + ':' + JSON.stringify(def.sprite.palette).length;
/** The decoration at full size, outlined: used up close. */
export function decoCanvas(def) {
  const k = keyOf(def);
  if (!big.has(k)) big.set(k, spriteCanvas(def.sprite));
  return big.get(k);
}
// ---------------------------------------------------------------- placing things
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Keep an item inside its band. */
export function clampSpot(def, x, y) {
  const b = BANDS[def.slot];
  const c = decoCanvas(def);
  const half = Math.floor(c.width / 2);
  return { x: Math.round(clamp(x, b.x0 + half, b.x1 - half)), y: Math.round(clamp(y, Math.max(b.y0, c.height - 1), b.y1)) };
}

/** The box an item covers in the desk view. */
export function itemBox(def, it) {
  const c = decoCanvas(def);
  const s = clampSpot(def, it.x, it.y); // kept in its band (things that used to stand on the floor now sit on the desk)
  return { x: Math.round(s.x - c.width / 2), y: Math.round(s.y - c.height + 1), w: c.width, h: c.height };
}

/** A free spot for something new: tries a few places and takes the least crowded. */
export function freeSpot(def, items) {
  const b = BANDS[def.slot];
  const others = items.filter((it) => it.placed !== false).map((it) => ({ it, d: decoDef(it.ref) })).filter((o) => o.d && o.d.slot === def.slot);
  const xs = [34, 166, 60, 140, 18, 182, 100];
  const y = def.slot === 'wall' ? 40 : def.slot === 'desk' ? 94 : b.y1;
  let best = null;
  for (const x of xs) {
    const s = clampSpot(def, x, y);
    const box = itemBox(def, s);
    const hit = others.reduce((n, o) => { const ob = itemBox(o.d, o.it); return n + Math.max(0, Math.min(box.x + box.w, ob.x + ob.w) - Math.max(box.x, ob.x)); }, 0);
    if (!best || hit < best.hit) best = { ...s, hit };
    if (!hit) break;
  }
  return { x: best.x, y: best.y };
}

/**
 * The decoration shrunk by s (0 < s < 1) for the office map, outlined. Each map pixel takes
 * the most common colour of the close-up pixels it covers (if enough of them are solid).
 */
export function decoScaled(def, s) {
  const k = keyOf(def) + '@' + s.toFixed(3);
  if (small.has(k)) return small.get(k);
  const raw = spriteCanvas(def.sprite, { outline: false });
  const w = raw.width, h = raw.height;
  const data = readPixels(raw);
  const mw = Math.max(1, Math.round(w * s)), mh = Math.max(1, Math.round(h * s));
  const out = makeCanvas(mw, mh);
  const octx = out.getContext('2d');
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const sx0 = Math.floor((x * w) / mw), sx1 = Math.max(sx0 + 1, Math.floor(((x + 1) * w) / mw));
    const sy0 = Math.floor((y * h) / mh), sy1 = Math.max(sy0 + 1, Math.floor(((y + 1) * h) / mh));
    const counts = new Map();
    let solid = 0, all = 0;
    for (let sy = sy0; sy < sy1; sy++) for (let sx = sx0; sx < sx1; sx++) {
      all++;
      const o = (sy * w + sx) * 4;
      if (data[o + 3] < 128) continue;
      solid++;
      const c = `rgb(${data[o]},${data[o + 1]},${data[o + 2]})`;
      counts.set(c, (counts.get(c) || 0) + 1);
    }
    if (solid * 2 < all) continue; // mostly see-through here
    octx.fillStyle = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    octx.fillRect(x, y, 1, 1);
  }
  const res = outlined(out);
  small.set(k, res);
  return res;
}

// ---------------------------------------------------------------- the map
// The close-up is mapped onto the desk on the office map, so everything shows where it sits
// up close, shrunk to the map's size. Up close: the wall is rows 4-72, the desk top 72-102,
// the floor 104-130, across the full 200 pixels.
const lerp = (v, a0, a1, b0, b1) => b0 + ((clamp(v, a0, a1) - a0) / (a1 - a0)) * (b1 - b0);

/**
 * How the close-up lands on a desk on the map: s = how much things shrink, at(slot, x, y) =
 * the bottom-centre on the map of something at (x, y) up close, fg(slot) = drawn in front of
 * people.
 * Only Xin's, Ashley's and the bottom row get this: they face away from us, the same way we
 * look at the close-up. Parker (sideways) and the top row (facing us) are seen from an angle
 * that doesn't match the close-up, so they get `few` instead: just 2 desk things, in tidy spots
 * beside the monitor ([x, y, f]: f = 0 their left, 1 their right). Click their desk to see it all.
 */
export function deskMapping(d) {
  if (d.kind === 'tall') { // Parker faces left: his left hand is toward the bottom of the map
    return { s: DESK_W / DV.w, fg: () => false, few: [[d.x + 7, d.y + 42, 0], [d.x + 7, d.y + 18, 1]] };
  }
  const x0 = d.kind === 'open' ? d.x : d.x0 + (d.kind === 'cubeBot' ? BOT_IN : CUBE_IN); // the desk's left edge
  const w = d.kind === 'open' ? d.w : DESK_W;
  const s = w / DV.w;
  if (d.kind === 'cubeTop') { // they face down at us: their left is our right
    return { s, fg: () => true, few: [[x0 + w - 6, TOP_DESK_Y + 11, 0], [x0 + 6, TOP_DESK_Y + 11, 1]] };
  }
  // Xin's, Ashley's and the bottom row: they face up, away from us, like the close-up. Mats lie
  // just behind the chair (where the floor shows in the close-up).
  const top = d.kind === 'open' ? d.y : BOT_DESK_Y, depth = d.kind === 'open' ? 18 : 15;
  const mx = (x) => x0 + x * s;
  return { s, fg: () => false, at: (slot, x, y) => (slot === 'wall' ? [mx(x), lerp(y, 4, 72, top - 12, top)]
    : slot === 'desk' ? [mx(x), lerp(y, 72, 102, top, top + depth)]
    : [mx(x), lerp(y, 104, 130, d.seat.y + 3, d.seat.y + 9)]) };
}

/** Parker's and the top row's: their leftmost and rightmost desk things, in the two spots. */
function fewPlacements(m, items) {
  const desk = (items || []).filter((it) => it.placed !== false).map((it) => ({ it, def: decoDef(it.ref) }))
    .filter((o) => o.def && o.def.slot === 'desk').sort((a, b) => a.it.x - b.it.x);
  const pick = desk.length > 2 ? [desk[0], desk[desk.length - 1]] : desk;
  const free = [...m.few];
  return pick.map((o) => {
    const f = clamp((o.it.x - BANDS.desk.x0) / (BANDS.desk.x1 - BANDS.desk.x0), 0, 1);
    free.sort((a, b) => Math.abs(a[2] - f) - Math.abs(b[2] - f));
    const [x, y] = free.shift();
    return { it: o.it, def: o.def, x, y, s: m.s, fg: m.fg('desk') };
  });
}

/**
 * Where a desk's decorations go on the office map: every placed item, at the same place as up
 * close, shrunk to fit (Parker and the top row: just 2). Returns [{ it, def, x, y, s, fg }]
 * (x, y = its bottom-centre).
 */
export function mapPlacements(d, items) {
  const m = deskMapping(d);
  if (m.few) return fewPlacements(m, items);
  const out = [];
  (items || []).filter((it) => it.placed !== false).forEach((it) => {
    const def = decoDef(it.ref);
    if (!def) return;
    const spot = clampSpot(def, it.x, it.y);
    const at = m.at(def.slot, spot.x, spot.y);
    if (at) out.push({ it, def, x: at[0], y: at[1], s: m.s, fg: m.fg(def.slot), z: spot.y });
  });
  // back to front, like up close
  return out.sort((a, b) => a.z - b.z);
}

// ---------------------------------------------------------------- the desk view
const W = {
  wall: '#e6d9bf', wallD: '#dacbaa', wallL: '#efe5d0', trim: '#cbb994', trimL: '#f3ead8',
  desk: '#c99a68', deskL: '#ddb383', deskD: '#9f7249', deskLine: '#bb8c5c', leg: '#6d4d33',
};

/**
 * Draw a cubicle as seen from its chair onto a 200 x 130 context.
 * items: the decorations ({ ref, x, y, placed }); carpetFn: the room's carpet painter.
 */
export function drawDeskView(ctx, items, carpetFn) {
  ctx.clearRect(0, 0, DV.w, DV.h);
  // the cubicle wall: oatmeal fabric with a soft weave
  rect(ctx, 0, 0, DV.w, 74, W.wall);
  const r = rng(7);
  for (let k = 0; k < 700; k++) px(ctx, Math.floor(r() * DV.w), 4 + Math.floor(r() * 68), r() < 0.5 ? W.wallD : W.wallL);
  for (let y = 8; y < 72; y += 4) for (let x = (y / 4) % 2 ? 0 : 2; x < DV.w; x += 4) px(ctx, x, y, W.wallD);
  rect(ctx, 0, 0, DV.w, 4, W.trim); rect(ctx, 0, 0, DV.w, 1, W.trimL);
  rect(ctx, 0, 4, 3, 70, W.trim); rect(ctx, DV.w - 3, 4, 3, 70, W.trim); // the side panels' edges
  // the carpet under the desk
  carpetFn(ctx, 0, 104, DV.w, DV.h - 104, 3);
  rect(ctx, 0, 104, DV.w, 3, 'rgba(0,0,0,0.12)');

  const list = (items || []).filter((it) => it.placed !== false).map((it) => ({ it, def: decoDef(it.ref) })).filter((o) => o.def);
  const drawSet = (slot) => list.filter((o) => o.def.slot === slot).sort((a, b) => a.it.y - b.it.y).forEach(({ it, def }) => {
    const b = itemBox(def, it);
    ctx.drawImage(decoCanvas(def), b.x, b.y);
  });
  drawSet('wall');

  // the desk top, seen from the chair
  rect(ctx, 0, 72, DV.w, 30, W.desk);
  rect(ctx, 0, 72, DV.w, 1, W.deskD);
  rect(ctx, 0, 73, DV.w, 1, W.deskL);
  for (let y = 77; y < 101; y += 5) for (let x = (y * 7) % 23; x < DV.w; x += 31) rect(ctx, x, y, 9 + ((x + y) % 7), 1, W.deskLine);
  rect(ctx, 0, 102, DV.w, 5, W.deskD);
  rect(ctx, 0, 102, DV.w, 1, shade(W.deskD, 0.2));
  rect(ctx, 8, 107, 4, 23, W.leg); rect(ctx, DV.w - 12, 107, 4, 23, W.leg);

  // the monitor, keyboard and mouse
  rect(ctx, 96, 64, 8, 12, '#2f3542'); rect(ctx, 86, 75, 28, 3, '#2f3542'); rect(ctx, 86, 75, 28, 1, '#4a5160');
  rect(ctx, 72, 30, 56, 36, '#2f3542'); rect(ctx, 72, 30, 56, 1, '#4a5160');
  rect(ctx, 75, 33, 50, 29, '#1f2a36');
  const cols = ['#7fe0b0', '#f2cf4a', '#8fb8ff', '#f29c9c', '#c9a6f2'];
  const cr = rng(11);
  for (let j = 0; j < 9; j++) rect(ctx, 78 + (j % 3) * 3, 36 + j * 3, 6 + Math.floor(cr() * 26), 1, cols[Math.floor(cr() * cols.length)]);
  px(ctx, 123, 63, '#7fe0b0');
  rect(ctx, 70, 85, 60, 9, '#e7e7e7'); rect(ctx, 70, 93, 60, 1, '#bdbdbd');
  for (let j = 0; j < 3; j++) for (let i = 0; i < 14; i++) rect(ctx, 72 + i * 4 + (j % 2), 86 + j * 2 + 1, 3, 1, '#cfcfcf');
  rect(ctx, 134, 84, 18, 12, '#3f4d6b'); rect(ctx, 140, 86, 6, 8, '#e7e7e7'); rect(ctx, 140, 89, 6, 1, '#bdbdbd');

  drawSet('desk');
  drawSet('floor');
}
