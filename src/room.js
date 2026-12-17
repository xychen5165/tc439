// Room 439, drawn from Xin's hand-drawn floor plan. Everything is in "room pixels"
// (480 x 288); the game scales it up crisply.
//
// Top wall, left to right: window with a small cactus, computer desk, coffee counter,
// fridge, two-door cabinet, door, then Parker's tall desk and 3 cubicles.
// Left: two workstation columns facing each other, then a cubicle wall with a whiteboard.
// Middle: round table with 4 chairs. Below it: cabinet with a tall plant, then Xin's and
// Ashley's desks facing the door. Bottom wall: window, window, TV (behind Ashley's desk).
// Right: 3 top cubicles, the hallway, 3 bottom cubicles above a long window.
import { rect, px, shade, rng, drawSprite, spriteCanvas, tinyText, makeCanvas, outlined } from './pixel.js';
import { getDecoration } from './packs.js';

export const ROOM_W = 480;
export const ROOM_H = 288;
export const CLOCK_POS = { x: 57, y: 6 }; // top-left of the 17x17 wall clock
export const TV_POS = { x: 227, y: 262 }; // top-left of the 44x22 TV
export const TABLE = { x: 168, y: 108 }; // centre of the round table
export const TABLE_SPRITE = { x: 150, y: 95, w: 37, h: 28, depthY: 112 }; // drawn between the people around it

const C = {
  wall: '#efe2c9', wallD: '#e3d3b6', trim: '#7a5a44', base: '#8f6d52',
  wood: '#dcb78c', woodD: '#cba57a', woodL: '#e6c49c', woodLine: '#b98f66',
  carpet: '#aab7c9', carpetD: '#9eabbf', carpetL: '#b6c2d2',
  part: '#8794ad', partTop: '#d4dae5', partD: '#66728a', partDot: '#7c89a3',
  desk: '#c99a68', deskL: '#ddb383', deskD: '#9f7249', leg: '#6d4d33',
  mon: '#2f3542', screen: '#6fd0c4', key: '#e7e7e7', keyD: '#bdbdbd',
  chair: '#3d4b66', chairL: '#5a6b8a', chairD: '#2c374d',
  ws: '#dcd6ca', wsL: '#ece7dc', wsD: '#b5ad9f',
  glass: '#9fd6f2', glassL: '#d8f1ff',
  outer: '#4e3c30',
};

// ---- desks. seat = where the sitter's feet go; view = which way they face on screen.
// The ids stay the same as before so existing saves keep their desks.
const TOP_X = (i) => 300 + 58 * i;
export const DESKS = [
  { id: 'xin', label: 'Desk by the plant (faces the door)', kind: 'open', x: 152, y: 182, w: 62, seat: { x: 183, y: 236, view: 'back' } },
  { id: 'ashley', label: 'Desk under the TV (faces the door)', kind: 'open', x: 218, y: 182, w: 62, seat: { x: 249, y: 236, view: 'back' } },
  { id: 'parker', label: 'Desk by the door', kind: 'tall', x: 249, y: 52, w: 22, h: 56, seat: { x: 284, y: 98, view: 'side' } },
  ...[0, 1, 2].map((i) => ({ id: `top${i + 1}`, label: `Top cubicle ${i + 1}`, kind: 'cubeTop', x0: TOP_X(i), seat: { x: TOP_X(i) + 30, y: 102, view: 'front' } })),
  ...[0, 1, 2].map((i) => ({ id: `bot${i + 1}`, label: `Window cubicle ${i + 1}`, kind: 'cubeBot', x0: TOP_X(i), seat: { x: TOP_X(i) + 24, y: 234, view: 'back' } })),
];
export const deskById = (id) => DESKS.find((d) => d.id === id);

// The computer workstation: two columns facing each other down the left side.
// Column 1 ("computer" + "work station") has its seats on its right side.
// Column 2 ("more" + "work station") has its seats on its left side.
const WS_COL1_X = 8, WS_COL2_X = 84, WS_W = 22;
const WS_SEAT_Y = [108, 190, 240];
export const STATIONS = [
  ...WS_SEAT_Y.map((y, i) => ({ id: `ws${i + 1}`, seat: { x: 44, y, view: 'side' } })),
  ...WS_SEAT_Y.map((y, i) => ({ id: `ws${i + 4}`, seat: { x: 70, y, view: 'side', flip: true } })),
];

// Where people in a meeting gather: the 4 chairs at the round table, then standing beside it.
export const MEETING_SPOTS = [
  { x: TABLE.x, y: 96, view: 'front' },
  { x: TABLE.x, y: 134, view: 'back' },
  { x: 146, y: 116, view: 'side', flip: true },
  { x: 190, y: 116, view: 'side' },
  { x: 212, y: 96, view: 'side', stand: true },
  { x: 212, y: 140, view: 'front', stand: true },
];
// Extra standing room around the table, used when the whole office gathers for the Tuesday meeting.
export const GATHER_SPOTS = [
  { x: 142, y: 152, view: 'back', stand: true },
  { x: 168, y: 156, view: 'back', stand: true },
  { x: 194, y: 152, view: 'back', stand: true },
  { x: 134, y: 80, view: 'side', flip: true, stand: true },
  { x: 232, y: 118, view: 'side', stand: true },
  { x: 232, y: 150, view: 'side', stand: true },
];

/** Where each decoration slot sits for a desk: bottom-centre anchor. */
export function slotAnchors(d) {
  if (d.kind === 'open') return { desk1: [d.x + 9, 194], desk2: [d.x + d.w - 9, 194], wall: [d.x + d.w / 2 + (d.id === 'xin' ? 18 : -18), 179], floor: [d.x + (d.id === 'xin' ? 6 : d.w - 4), 238] };
  if (d.kind === 'tall') return { desk1: [d.x + 11, 72], desk2: [d.x + 11, 96], wall: [d.x + 11, 40], floor: [d.x + 11, 124] };
  if (d.kind === 'cubeTop') return { desk1: [d.x0 + 44, 106], desk2: [d.x0 + 14, 110], wall: [d.x0 + 30, 38], floor: [d.x0 + 47, 122] };
  return { desk1: [d.x0 + 38, 196], desk2: [d.x0 + 9, 194], wall: [d.x0 + 8, 181], floor: [d.x0 + 48, 262] };
}

function drawDeco(ctx, ref, ax, ay) {
  const d = getDecoration(ref);
  if (!d) return;
  const c = spriteCanvas(d.sprite);
  ctx.drawImage(c, Math.round(ax - c.width / 2), Math.round(ay - c.height));
}

// ---------------------------------------------------------------- pieces
function hPanel(ctx, x, y, w) { // low cubicle wall running left-right; y = top of the face
  rect(ctx, x, y - 2, w, 2, C.partTop);
  rect(ctx, x, y, w, 9, C.part);
  for (let i = x + 1; i < x + w; i += 3) px(ctx, i, y + 3 + ((i >> 1) % 2) * 3, C.partDot);
  rect(ctx, x, y + 8, w, 1, C.partD);
}
function vPanel(ctx, x, y, h) { // cubicle wall running up-down, seen from above
  rect(ctx, x, y, 4, h, C.part);
  rect(ctx, x, y, 1, h, C.partTop);
  rect(ctx, x + 3, y, 1, h, C.partD);
  rect(ctx, x, y + h, 4, 8, C.partD);
  rect(ctx, x, y + h, 1, 8, C.part);
}
function monitorFront(ctx, x, y) {
  rect(ctx, x, y, 18, 12, C.mon);
  rect(ctx, x + 1, y + 1, 16, 9, '#1f2a36');
  const r = rng(x * 7 + y);
  for (let j = 0; j < 4; j++) {
    const cols = ['#7fe0b0', '#f2cf4a', '#8fb8ff', '#f29c9c'];
    rect(ctx, x + 2 + (j % 2) * 2, y + 2 + j * 2, 4 + Math.floor(r() * 9), 1, cols[Math.floor(r() * 4)]);
  }
  rect(ctx, x + 8, y + 12, 2, 2, C.mon);
  rect(ctx, x + 5, y + 14, 8, 1, C.mon);
}
function monitorBack(ctx, x, y) {
  rect(ctx, x, y, 16, 11, '#59606e');
  rect(ctx, x + 1, y + 1, 14, 1, '#6f7787');
  rect(ctx, x + 6, y + 4, 4, 3, '#4a505c');
  rect(ctx, x + 7, y + 11, 2, 2, '#4a505c');
}
function keyboard(ctx, x, y) {
  rect(ctx, x, y, 14, 4, C.key);
  for (let i = 1; i < 13; i += 2) px(ctx, x + i, y + 1, C.keyD);
  for (let i = 2; i < 12; i += 2) px(ctx, x + i, y + 2, C.keyD);
  rect(ctx, x + 17, y + 1, 3, 3, C.key); px(ctx, x + 18, y + 1, C.keyD);
}
function deskTop(ctx, x, y, w, h = 16, face = 6) {
  rect(ctx, x, y, w, h, C.desk);
  rect(ctx, x, y, w, 1, C.deskL);
  rect(ctx, x, y + h, w, face, C.deskD);
  rect(ctx, x, y + h, w, 1, shade(C.deskD, -0.15));
  rect(ctx, x + 2, y + h + face, 2, 3, C.leg);
  rect(ctx, x + w - 4, y + h + face, 2, 3, C.leg);
}
export function chairBack(ctx, cx, y) { // the back of an office chair (seen from behind)
  rect(ctx, cx - 7, y, 14, 10, C.chair);
  rect(ctx, cx - 7, y, 14, 2, C.chairL);
  rect(ctx, cx - 7, y + 9, 14, 1, C.chairD);
  rect(ctx, cx - 1, y + 10, 2, 3, C.chairD);
  rect(ctx, cx - 6, y + 13, 12, 2, C.chairD);
}
function chairSeatBehind(ctx, cx, y) { // chair seen from the front, behind its sitter
  rect(ctx, cx - 7, y, 14, 14, C.chair);
  rect(ctx, cx - 6, y + 1, 12, 2, C.chairL);
  rect(ctx, cx - 8, y + 16, 16, 4, C.chairD);
}
function chairSide(ctx, x, y, flip) { // chair seen from the side; back on the right unless flip
  const bx = flip ? x - 14 : x + 8;
  rect(ctx, bx, y, 4, 16, C.chair);
  rect(ctx, bx, y, 4, 2, C.chairL);
  rect(ctx, flip ? x - 12 : x - 4, y + 14, 16, 4, C.chairD);
  rect(ctx, flip ? x - 5 : x + 3, y + 18, 2, 5, C.chairD);
}

const BIG_PLANT = {
  palette: { g: '#5fae4e', G: '#3d7a3a', l: '#8fd06e' },
  rows: [
    '........gg..........', '.......glgg....gg...', '..gg...gglgG..glgg..', '.glgg...ggGG.gglggG.',
    '.gglgg...gGG.glgGG..', '..ggGGg..GG.gggGG...', '....gGGg.G..gGG.....', '..ggg.GGgG.gG...gg..',
    '.glgggg.GGGG..gglgg.', 'gglggGGg.GG.gglggGG.', '.gggGG...GG.ggGGG...', '....gg..GG..........', '........G...........',
  ],
};
const CACTUS = {
  palette: { g: '#5fa35a', G: '#3f7a45', f: '#ec8fb8', p: '#c46a46', P: '#9c4e34' },
  rows: ['..f..', '.ggg.', 'gGgGg', 'g.gGg', '..gg.', '.ppp.', '.pPp.'],
};

// ---------------------------------------------------------------- the room
export function drawRoomBG(ctx, decorOf = () => ({})) {
  // floor: warm wood, carpet tiles in the cubicle areas
  rect(ctx, 0, 0, ROOM_W, ROOM_H, C.wood);
  for (let y = 48; y < ROOM_H; y += 8) {
    rect(ctx, 0, y, ROOM_W, 1, C.woodLine);
    const off = ((y / 8) % 3) * 21;
    for (let x = off; x < ROOM_W; x += 64) rect(ctx, x, y, 1, 8, C.woodLine);
    const r = rng(y);
    for (let k = 0; k < 10; k++) rect(ctx, Math.floor(r() * ROOM_W), y + 2 + Math.floor(r() * 4), 3 + Math.floor(r() * 5), 1, r() < 0.5 ? C.woodD : C.woodL);
  }
  const carpet = (x, y, w, h) => {
    rect(ctx, x, y, w, h, C.carpet);
    for (let j = 0; j < h; j += 12) for (let i = 0; i < w; i += 12) if (((i + j) / 12) % 2 === 0) rect(ctx, x + i, y + j, Math.min(12, w - i), Math.min(12, h - j), C.carpetD);
    for (let k = 0; k < (w * h) / 40; k++) px(ctx, x + ((k * 37) % w), y + ((k * 53) % h), C.carpetL);
  };
  carpet(300, 48, 174, 78); // top cubicles
  carpet(300, 172, 174, 106); // bottom cubicles

  // the hallway between the two rows of cubicles: a long runner rug
  rect(ctx, 300, 136, 174, 26, '#8f6d52');
  rect(ctx, 302, 138, 170, 22, '#b9895c');
  for (let i = 306; i < 470; i += 8) { px(ctx, i, 140, '#d9b07c'); px(ctx, i + 4, 157, '#d9b07c'); }
  rect(ctx, 302, 148, 170, 1, '#a57650');

  // window light on the floor
  ctx.globalAlpha = 0.16;
  rect(ctx, 120, 246, 44, 32, '#fff6c8'); rect(ctx, 166, 246, 50, 32, '#fff6c8');
  rect(ctx, 302, 254, 170, 24, '#fff6c8');
  ctx.globalAlpha = 1;

  // walls
  rect(ctx, 0, 0, ROOM_W, 48, C.wall);
  for (let x = 0; x < ROOM_W; x += 6) rect(ctx, x, 6, 1, 36, C.wallD);
  rect(ctx, 0, 0, ROOM_W, 4, C.trim);
  rect(ctx, 0, 4, ROOM_W, 1, shade(C.trim, 0.25));
  rect(ctx, 0, 43, ROOM_W, 5, C.base);
  rect(ctx, 0, 43, ROOM_W, 1, shade(C.base, 0.25));
  rect(ctx, 0, 48, ROOM_W, 3, 'rgba(0,0,0,0.08)');
  rect(ctx, 0, 0, 6, ROOM_H, C.outer);
  rect(ctx, ROOM_W - 6, 0, 6, ROOM_H, C.outer);
  rect(ctx, 0, ROOM_H - 10, ROOM_W, 10, C.outer);

  // ---- top wall, left to right
  wallWindowWithCactus(ctx);
  computerDesk(ctx);
  coffeeStation(ctx);
  fridge(ctx);
  tallCabinet(ctx);
  door(ctx);
  // the "439 TC" plate beside the door
  rect(ctx, 247, 14, 14, 14, '#2f3542'); rect(ctx, 247, 14, 14, 1, '#59606e');
  tinyText(ctx, '439', 248, 16, '#f4efe4');
  tinyText(ctx, 'TC', 250, 22, '#f2cf4a');

  // ---- the two workstation columns
  wsColumn(ctx, WS_COL1_X, true, true);
  wsColumn(ctx, WS_COL2_X, false, false);
  STATIONS.forEach((s) => chairSide(ctx, s.seat.x, s.seat.y - 22, !!s.seat.flip));

  // ---- cubicle wall with the whiteboard on its right face
  vPanel(ctx, 112, 58, 212);
  whiteboard(ctx);

  // ---- round table chairs (the table itself is drawn in the game, between the people)
  chairSeatBehind(ctx, TABLE.x, 64);
  chairSide(ctx, 146, 94, true);
  chairSide(ctx, 190, 94, false);

  // ---- cabinet with the tall plant, next to Xin's desk
  rect(ctx, 127, 176, 22, 6, C.deskL); rect(ctx, 127, 182, 22, 24, C.desk); rect(ctx, 127, 194, 22, 1, C.deskD);
  rect(ctx, 127, 206, 22, 2, C.deskD);
  rect(ctx, 136, 186, 4, 1, C.leg); rect(ctx, 136, 198, 4, 1, C.leg);
  const plant = outlined(spriteToCanvasRaw(BIG_PLANT));
  rect(ctx, 136, 150, 2, 18, '#4f7a3a'); // the tall stem
  ctx.drawImage(plant, 126, 132);
  ctx.drawImage(plant, 128, 142);
  rect(ctx, 135, 160, 6, 8, '#6b4a30');
  rect(ctx, 131, 166, 14, 12, '#c46a46'); rect(ctx, 130, 164, 16, 3, '#dc8a5e'); rect(ctx, 131, 172, 14, 1, '#9c4e34');

  // ---- Xin's & Ashley's desks: one long desk split in two, facing the door,
  // with a low panel in front for privacy
  hPanel(ctx, 152, 170, 128);
  vPanel(ctx, 214, 172, 34);
  DESKS.filter((d) => d.kind === 'open').forEach((d) => {
    deskTop(ctx, d.x, d.y, d.w);
    monitorFront(ctx, d.x + d.w / 2 - 9, d.y - 4);
    keyboard(ctx, d.x + d.w / 2 - 10, d.y + 12);
    decorate(ctx, d, decorOf(d.id), ['wall', 'desk1', 'desk2', 'floor']);
  });

  // ---- Parker's tall cubicle-and-desk by the door, chair on its right
  const pd = deskById('parker');
  rect(ctx, pd.x - 3, pd.y - 4, 3, pd.h + 10, C.partD); // its own little side wall
  rect(ctx, pd.x, pd.y, pd.w, pd.h, C.desk); rect(ctx, pd.x, pd.y, pd.w, 1, C.deskL);
  rect(ctx, pd.x, pd.y, pd.w, 10, C.deskL); rect(ctx, pd.x, pd.y + 10, pd.w, 1, C.deskD); // hutch shelf
  rect(ctx, pd.x, pd.y + pd.h - 14, pd.w, 1, C.deskD); // drawer line
  rect(ctx, pd.x + 8, pd.y + pd.h - 9, 6, 1, C.leg);
  rect(ctx, pd.x, pd.y + pd.h, pd.w, 6, C.deskD);
  rect(ctx, pd.x + pd.w - 6, pd.y + 18, 4, 16, C.mon); rect(ctx, pd.x + pd.w - 2, pd.y + 19, 1, 14, '#7fe0b0'); rect(ctx, pd.x + pd.w - 10, pd.y + 24, 4, 4, C.mon);
  rect(ctx, pd.x + pd.w - 6, pd.y + 36, 4, 9, C.key);
  chairSide(ctx, pd.seat.x, pd.seat.y - 22, false);
  decorate(ctx, pd, decorOf('parker'), ['wall', 'desk1', 'desk2', 'floor']);

  // ---- top cubicles: against the top wall, desk at the front, sitter faces into the room
  [0, 1, 2, 3].forEach((i) => vPanel(ctx, TOP_X(i) - 2, 44, 80));
  DESKS.filter((d) => d.kind === 'cubeTop').forEach((d) => {
    hPanel(ctx, d.x0 + 2, 124, 32); // front panel, with the way in on the right
    chairSeatBehind(ctx, d.seat.x, d.seat.y - 32);
    decorate(ctx, d, decorOf(d.id), ['wall', 'floor']);
  });

  // ---- bottom cubicles: desk at the back (hallway side), sitter faces it
  [0, 1, 2, 3].forEach((i) => vPanel(ctx, TOP_X(i) - 2, 170, 100));
  DESKS.filter((d) => d.kind === 'cubeBot').forEach((d) => {
    const x0 = d.x0;
    hPanel(ctx, x0 + 2, 172, 34); // back panel, with the way in on the right
    deskTop(ctx, x0 + 6, 186, 36, 12, 5);
    monitorFront(ctx, x0 + 15, 176);
    keyboard(ctx, x0 + 12, 193);
    decorate(ctx, d, decorOf(d.id), ['wall', 'desk1', 'desk2', 'floor']);
  });

  // ---- bottom wall: window, window, (the TV), and the long window under the cubicles
  [[120, 44], [166, 50], [302, 170]].forEach(([x, w]) => {
    rect(ctx, x, ROOM_H - 10, w, 8, C.glass);
    rect(ctx, x, ROOM_H - 10, w, 1, C.glassL);
    for (let k = x + 42; k < x + w - 4; k += 42) rect(ctx, k, ROOM_H - 10, 1, 8, C.trim);
    if (w < 60) rect(ctx, x + Math.floor(w / 2), ROOM_H - 10, 1, 8, C.trim);
    rect(ctx, x - 1, ROOM_H - 11, w + 2, 1, C.trim);
  });
}

function spriteToCanvasRaw(s) {
  const c = makeCanvas(Math.max(...s.rows.map((r) => r.length)), s.rows.length);
  drawSprite(c.getContext('2d'), s, 0, 0);
  return c;
}

function decorate(ctx, d, decor, slots) {
  const a = slotAnchors(d);
  slots.forEach((s) => { if (decor && decor[s]) drawDeco(ctx, decor[s], a[s][0], a[s][1]); });
}

/** Things that must be drawn in front of people (chair backs, front desks). */
export function drawRoomFG(ctx, decorOf = () => ({})) {
  DESKS.forEach((d) => {
    if (d.seat.view === 'back') chairBack(ctx, d.seat.x, d.seat.y - 9);
  });
  chairBack(ctx, TABLE.x, 134 - 9); // the round-table chair nearest us
  // top cubicle desks sit in front of their people
  DESKS.filter((d) => d.kind === 'cubeTop').forEach((d) => {
    const x0 = d.x0;
    rect(ctx, x0 + 4, 96, 46, 12, C.desk); rect(ctx, x0 + 4, 96, 46, 1, C.deskL);
    rect(ctx, x0 + 4, 108, 46, 6, C.deskD); rect(ctx, x0 + 4, 108, 46, 1, shade(C.deskD, -0.15));
    rect(ctx, x0 + 6, 114, 2, 3, C.leg); rect(ctx, x0 + 46, 114, 2, 3, C.leg);
    monitorBack(ctx, x0 + 6, 86);
    rect(ctx, x0 + 24, 99, 14, 3, C.keyD);
    decorate(ctx, d, decorOf(d.id), ['desk1', 'desk2']);
  });
  // the TV's wall brackets, mounted high behind Ashley's desk
  rect(ctx, TV_POS.x + 12, ROOM_H - 12, 4, 4, '#3a3f4b'); rect(ctx, TV_POS.x + 28, ROOM_H - 12, 4, 4, '#3a3f4b');
}

/** The round table, drawn on its own so people can sit behind and in front of it. */
export function drawRoundTable(ctx) {
  const cx = 18, cy = 12;
  rect(ctx, cx - 2, cy + 8, 4, 12, C.leg); rect(ctx, cx - 7, cy + 19, 14, 2, C.leg);
  for (let dy = -11; dy <= 9; dy++) {
    const w = Math.round(Math.sqrt(Math.max(0, 1 - (dy / 11) ** 2)) * 17);
    rect(ctx, cx - w, cy + dy, w * 2, 1, dy > 6 ? C.deskD : C.desk);
  }
  rect(ctx, cx - 10, cy - 9, 11, 1, C.deskL);
  // a plate of snacks
  rect(ctx, cx - 6, cy - 3, 10, 4, '#f4efe4'); px(ctx, cx - 4, cy - 2, '#e2574c'); px(ctx, cx - 1, cy - 2, '#f2cf4a'); px(ctx, cx + 1, cy - 1, '#9b6a45');
}

// ---------------------------------------------------------------- wall pieces
function wallWindowWithCactus(ctx) {
  const x = 10, y = 9, w = 26, h = 25;
  rect(ctx, x - 2, y - 2, w + 4, h + 4, C.trim);
  rect(ctx, x, y, w, h, C.glass);
  rect(ctx, x, y, w, 1, C.glassL);
  rect(ctx, x + 3, y + 3, 6, 1, C.glassL); rect(ctx, x + 3, y + 4, 3, 1, C.glassL);
  rect(ctx, x + Math.floor(w / 2), y, 1, h, C.trim);
  rect(ctx, x - 3, y + h, w + 6, 3, '#9b7457'); // sill
  const cactus = outlined(spriteToCanvasRaw(CACTUS));
  ctx.drawImage(cactus, x + w - 12, y + h - cactus.height + 1);
}

function computerDesk(ctx) {
  const x = 40, w = 36;
  monitorFront(ctx, x + 9, 26);
  rect(ctx, x + 28, 30, 5, 10, '#3a3f4b'); px(ctx, x + 30, 32, '#7fe0b0'); // the tower
  deskTop(ctx, x, 40, w, 8, 5);
  keyboard(ctx, x + 6, 43);
}

function coffeeStation(ctx) {
  const x = 80, w = 70;
  // upper cabinets
  rect(ctx, x, 6, w, 14, '#a8774e'); rect(ctx, x, 6, w, 1, '#c39167'); rect(ctx, x, 19, w, 1, '#7d5535');
  for (let i = 0; i < 4; i++) { rect(ctx, x + 1 + i * 17, 7, 16, 12, '#b5845a'); rect(ctx, x + 1 + i * 17 + (i % 2 ? 2 : 13), 11, 1, 4, '#e8d2a6'); }
  // tiled backsplash
  rect(ctx, x, 20, w, 18, '#f4f1ea');
  for (let yy = 20; yy < 38; yy += 4) rect(ctx, x, yy, w, 1, '#ddd6c9');
  for (let yy = 20; yy < 38; yy += 4) for (let xx = x + ((yy / 4) % 2) * 3; xx < x + w; xx += 6) rect(ctx, xx, yy, 1, 4, '#ddd6c9');
  // counter top and base cabinets
  rect(ctx, x - 2, 38, w + 4, 12, '#d9cbb2'); rect(ctx, x - 2, 38, w + 4, 1, '#ece2cf');
  rect(ctx, x - 2, 50, w + 4, 12, '#a8774e'); rect(ctx, x - 2, 50, w + 4, 1, '#7d5535');
  for (let i = 0; i < 3; i++) { rect(ctx, x + i * 24, 52, 22, 9, '#b5845a'); rect(ctx, x + i * 24 + 10, 54, 3, 1, '#e8d2a6'); }
  // coffee machine with carafe
  rect(ctx, x + 3, 24, 14, 20, '#3a3f4b'); rect(ctx, x + 3, 24, 14, 2, '#59606e');
  rect(ctx, x + 5, 27, 10, 3, '#59606e'); px(ctx, x + 14, 28, '#e2574c'); px(ctx, x + 12, 28, '#7fe0b0');
  rect(ctx, x + 6, 34, 8, 8, '#cfe6f2'); rect(ctx, x + 6, 38, 8, 4, '#6b4129'); rect(ctx, x + 6, 34, 8, 1, '#3a3f4b'); rect(ctx, x + 14, 36, 2, 3, '#3a3f4b');
  rect(ctx, x + 3, 42, 14, 2, '#2f3542');
  // electric kettle
  rect(ctx, x + 21, 34, 8, 8, '#d0d5db'); rect(ctx, x + 22, 33, 6, 1, '#e6e9ec'); rect(ctx, x + 19, 35, 2, 2, '#d0d5db'); rect(ctx, x + 29, 35, 2, 5, '#8c939c'); rect(ctx, x + 20, 42, 10, 2, '#3a3f4b'); px(ctx, x + 22, 39, '#4fa3e0');
  // mug tree
  rect(ctx, x + 36, 28, 1, 15, '#7d5535'); rect(ctx, x + 33, 43, 7, 1, '#7d5535');
  [['#e2574c', 30, -4], ['#4f86d9', 34, 2], ['#f2cf4a', 38, -4]].forEach(([c, yy, dx]) => { rect(ctx, x + 36 + dx, yy, 3, 3, c); px(ctx, x + 36 + (dx < 0 ? dx - 1 : dx + 3), yy + 1, c); });
  // jars: sugar, creamer, tea
  [['#f4efe4', '#ffffff'], ['#f2e1c0', '#fff3d6'], ['#cde6c0', '#6dbb5c']].forEach(([c, l], i) => {
    rect(ctx, x + 43 + i * 6, 37, 5, 7, c); rect(ctx, x + 43 + i * 6, 36, 5, 1, '#9b6a45'); rect(ctx, x + 44 + i * 6, 39, 3, 2, l);
  });
  // paper cups stack
  for (let k = 0; k < 4; k++) rect(ctx, x + 62, 32 + k * 3, 5, 3, k % 2 ? '#f4efe4' : '#e8e2d6');
  // a tiny coffee sign
  rect(ctx, x + 20, 22, 12, 9, '#2f3542'); rect(ctx, x + 23, 25, 5, 4, '#f4efe4'); px(ctx, x + 28, 26, '#f4efe4'); px(ctx, x + 24, 24, '#c8c8c8'); px(ctx, x + 26, 23, '#c8c8c8');
}
export const STEAM_POS = { x: 89, y: 33 }; // where the coffee pot's steam starts

function fridge(ctx) {
  const x = 155, y = 6;
  rect(ctx, x, y, 22, 56, '#e9edf0'); rect(ctx, x + 19, y, 3, 56, '#cfd6dc'); rect(ctx, x, y, 22, 1, '#ffffff');
  rect(ctx, x, y + 18, 22, 1, '#b8c1c9');
  rect(ctx, x + 2, y + 8, 1, 6, '#9aa4ad'); rect(ctx, x + 2, y + 22, 1, 12, '#9aa4ad');
  [['#e2574c', 8, 26], ['#f2cf4a', 12, 30], ['#4f86d9', 15, 24], ['#6dbb5c', 9, 38]].forEach(([c, dx, dy]) => rect(ctx, x + dx, y + dy, 2, 2, c));
  rect(ctx, x + 6, y + 42, 9, 8, '#fff7c2'); rect(ctx, x + 7, y + 44, 6, 1, '#b8a76a'); rect(ctx, x + 7, y + 46, 4, 1, '#b8a76a'); px(ctx, x + 10, y + 42, '#e2574c');
  rect(ctx, x + 1, y + 56, 20, 2, '#59606e');
}

function tallCabinet(ctx) { // the two-door cabinet between the fridge and the door
  const x = 181, y = 8, w = 24, h = 54;
  rect(ctx, x, y, w, h, '#a8774e'); rect(ctx, x, y, w, 1, '#c39167');
  rect(ctx, x + 1, y + 2, w / 2 - 2, h - 4, '#b5845a'); rect(ctx, x + w / 2 + 1, y + 2, w / 2 - 2, h - 4, '#b5845a');
  rect(ctx, x + w / 2 - 1, y + 1, 2, h - 2, '#7d5535');
  rect(ctx, x + w / 2 - 3, y + 26, 1, 3, '#e8d2a6'); rect(ctx, x + w / 2 + 2, y + 26, 1, 3, '#e8d2a6'); // the two knobs
  rect(ctx, x, y + h, w, 2, '#7d5535');
}

function door(ctx) {
  const x = 212, y = 6;
  rect(ctx, x - 3, y - 2, 34, 44, '#6b4f3a');
  rect(ctx, x, y, 28, 42, '#b98a5e');
  rect(ctx, x + 3, y + 3, 22, 14, '#a57650'); rect(ctx, x + 3, y + 21, 22, 18, '#a57650');
  rect(ctx, x + 8, y + 5, 12, 9, '#a9d8f5'); rect(ctx, x + 8, y + 5, 12, 1, '#d8f1ff');
  rect(ctx, x + 22, y + 22, 3, 3, '#f2c744'); px(ctx, x + 22, y + 22, '#fff1a8');
  rect(ctx, x - 2, 48, 32, 8, '#7a5b8c'); rect(ctx, x, 50, 28, 4, '#8d6ea0');
}

function wsColumn(ctx, x, seatsOnRight, isComputer) {
  // two sections, like the sketch: the top one ("computer" or "more") and the long "work station"
  [[60, 64], [128, 142]].forEach(([y, h]) => {
    rect(ctx, x, y, WS_W, h, C.ws);
    rect(ctx, x, y, WS_W, 1, C.wsL);
    rect(ctx, seatsOnRight ? x : x + WS_W - 3, y, 3, h, C.wsD); // the back edge
    rect(ctx, x, y + h, WS_W, 4, C.wsD);
  });
  // low partitions: top, between the sections, between the two work-station seats
  [58, 126, 214].forEach((y) => hPanel(ctx, x - 2, y, WS_W + 4));
  WS_SEAT_Y.forEach((sy, i) => {
    const y = sy - 22;
    if (seatsOnRight) {
      rect(ctx, x + 4, y - 2, 5, 16, C.mon); rect(ctx, x + 8, y - 1, 3, 13, '#7fe0b0'); rect(ctx, x + 9, y, 1, 2, '#1f2a36'); rect(ctx, x + 9, y + 4, 1, 5, '#1f2a36');
      rect(ctx, x + 14, y + 2, 4, 12, C.key); for (let k = 0; k < 5; k++) px(ctx, x + 15 + (k % 2), y + 4 + k * 2, C.keyD);
    } else {
      rect(ctx, x + WS_W - 9, y - 2, 5, 16, C.mon); rect(ctx, x + WS_W - 11, y - 1, 3, 13, '#7fe0b0'); rect(ctx, x + WS_W - 10, y, 1, 2, '#1f2a36'); rect(ctx, x + WS_W - 10, y + 4, 1, 5, '#1f2a36');
      rect(ctx, x + 4, y + 2, 4, 12, C.key); for (let k = 0; k < 5; k++) px(ctx, x + 5 + (k % 2), y + 4 + k * 2, C.keyD);
    }
    if (i === 0 && isComputer) { // the shared computer: a second screen and a big tower
      rect(ctx, x + 4, y + 16, 5, 14, C.mon); rect(ctx, x + 8, y + 17, 3, 11, '#8fb8ff');
      rect(ctx, x + 12, y + 18, 8, 12, '#3a3f4b'); px(ctx, x + 18, y + 20, '#7fe0b0'); rect(ctx, x + 13, y + 24, 6, 1, '#59606e');
    }
  });
}

function whiteboard(ctx) { // hung on the right face of the cubicle wall
  const x = 116, y = 118, w = 9, h = 44;
  rect(ctx, x, y, w, h, '#9aa4ad'); rect(ctx, x + 1, y + 1, w - 2, h - 2, '#fbfbf8');
  rect(ctx, x + 2, y + 4, 5, 1, '#4f86d9'); rect(ctx, x + 2, y + 7, 4, 1, '#4f86d9'); rect(ctx, x + 2, y + 10, 5, 1, '#4f86d9');
  rect(ctx, x + 2, y + 16, 1, 6, '#e2574c'); rect(ctx, x + 4, y + 14, 1, 8, '#6dbb5c'); rect(ctx, x + 6, y + 18, 1, 4, '#f2cf4a');
  px(ctx, x + 3, y + 28, '#e2574c'); px(ctx, x + 4, y + 27, '#e2574c'); px(ctx, x + 5, y + 28, '#e2574c'); px(ctx, x + 4, y + 29, '#e2574c');
  rect(ctx, x + 2, y + 34, 5, 1, '#2c2230'); rect(ctx, x + 2, y + 37, 3, 1, '#2c2230');
  rect(ctx, x + w, y + 8, 2, h - 16, '#7d858e'); px(ctx, x + w, y + 12, '#e2574c'); px(ctx, x + w, y + 16, '#4f86d9'); // marker tray
}

/** The wall clock: real time, redrawn every second. */
export function drawClock(ctx, date = new Date()) {
  ctx.clearRect(0, 0, 17, 17);
  const cx = 8, cy = 8;
  for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d <= 8.2) px(ctx, cx + dx, cy + dy, d > 6.6 ? '#7a5a44' : '#fbf8f0');
  }
  [[0, -5], [5, 0], [0, 5], [-5, 0]].forEach(([dx, dy]) => px(ctx, cx + dx, cy + dy, '#9aa4ad'));
  const hand = (frac, len, col) => {
    const a = frac * Math.PI * 2 - Math.PI / 2;
    for (let s = 0; s <= len; s += 0.5) px(ctx, Math.round(cx + Math.cos(a) * s), Math.round(cy + Math.sin(a) * s), col);
  };
  const h = date.getHours() % 12, m = date.getMinutes(), s = date.getSeconds();
  hand((h + m / 60) / 12, 3.2, '#2c2230');
  hand((m + s / 60) / 60, 5, '#2c2230');
  hand(s / 60, 5, '#e2574c');
  px(ctx, cx, cy, '#e2574c');
}

// ---------------------------------------------------------------- the TV
function weatherIcon(ctx, kind, x, y, isDay, t) {
  const sun = () => {
    const c = isDay ? '#f5cf3f' : '#e8e3c8';
    for (let dy = -3; dy <= 3; dy++) { const w = Math.round(Math.sqrt(Math.max(0, 9.5 - dy * dy))); rect(ctx, x + 5 - w, y + 5 + dy, w * 2, 1, c); }
    if (isDay) [[5, -1], [5, 11], [-1, 5], [11, 5], [1, 1], [9, 1], [1, 9], [9, 9]].forEach(([dx, dy]) => px(ctx, x + dx, y + dy, '#f5cf3f'));
    else rect(ctx, x + 6, y + 2, 3, 3, '#1a2a3a'); // a crescent moon
  };
  const cloud = (cx, cy, col = '#e6ebf2') => {
    rect(ctx, cx, cy + 2, 11, 4, col); rect(ctx, cx + 2, cy, 5, 2, col); rect(ctx, cx + 6, cy + 1, 3, 1, col);
    rect(ctx, cx, cy + 5, 11, 1, shade(col, -0.2));
  };
  const drops = (col, every) => { for (let i = 0; i < 4; i++) { const dy = (Math.floor(t / 300) + i * 2) % every; px(ctx, x + 2 + i * 3, y + 10 + dy, col); } };
  if (kind === 'clear') sun();
  else if (kind === 'partly') { sun(); cloud(x + 3, y + 5); }
  else if (kind === 'cloudy') { cloud(x, y + 1, '#c4ccd8'); cloud(x + 3, y + 5); }
  else if (kind === 'fog') { for (let i = 0; i < 4; i++) rect(ctx, x + (i % 2), y + 3 + i * 3, 11, 1, '#c4ccd8'); }
  else if (kind === 'rain' || kind === 'drizzle') { cloud(x + 1, y + 1, '#aeb7c6'); drops('#6fb8f2', 4); }
  else if (kind === 'snow') { cloud(x + 1, y + 1, '#d9dfe8'); drops('#ffffff', 4); }
  else if (kind === 'storm') { cloud(x + 1, y + 1, '#8c95a6'); rect(ctx, x + 6, y + 8, 2, 2, '#f5cf3f'); rect(ctx, x + 5, y + 10, 2, 2, '#f5cf3f'); px(ctx, x + 5, y + 12, '#f5cf3f'); }
  else { cloud(x + 1, y + 3, '#c4ccd8'); }
}

/**
 * The TV behind Ashley's desk: the weather, or during the team meeting a video call.
 * weather: { temp, unit, kind, isDay } or null when no city is set or it hasn't loaded.
 * call: null, or { faces: [{ skin, hair, shirt }], speaker } for the people working from home
 *   (an empty list shows the room's own camera). The speaker's tile lights up with sound bars.
 */
export function drawTV(ctx, call, t, weather) {
  const w = 44, h = 22;
  ctx.clearRect(0, 0, w, h);
  rect(ctx, 0, 0, w, h, '#1d2129');
  if (call) {
    rect(ctx, 2, 2, w - 4, h - 5, '#24324a');
    const faces = call.faces.length ? call.faces.slice(0, 4) : [{ skin: '#f6caa4', hair: '#5a3a2a', shirt: '#4f86d9', room: true }];
    const n = faces.length;
    const tw = n === 1 ? 24 : 18, th = n <= 2 ? 14 : 7;
    faces.forEach((f, i) => {
      const gx = n === 1 ? 10 : 3 + (i % 2) * 20, gy = n <= 2 ? 3 : 3 + Math.floor(i / 2) * 8;
      rect(ctx, gx, gy, tw, th, '#33415c');
      const big = th > 8;
      const cx = gx + Math.floor(tw / 2);
      if (big) { // a head and shoulders
        rect(ctx, cx - 3, gy + 2, 6, 2, f.hair); rect(ctx, cx - 3, gy + 4, 6, 4, f.skin); rect(ctx, cx - 3, gy + 4, 1, 2, f.hair); rect(ctx, cx + 2, gy + 4, 1, 2, f.hair);
        px(ctx, cx - 2, gy + 5, '#2c2230'); px(ctx, cx + 1, gy + 5, '#2c2230');
        rect(ctx, cx - 5, gy + 9, 10, th - 9, f.shirt);
      } else { rect(ctx, cx - 2, gy + 1, 4, 1, f.hair); rect(ctx, cx - 2, gy + 2, 4, 2, f.skin); rect(ctx, cx - 3, gy + 4, 6, 3, f.shirt); }
      if (i === call.speaker % n) { // who's talking: a green frame and bouncing sound bars
        rect(ctx, gx, gy, tw, 1, '#7fe0b0'); rect(ctx, gx, gy + th - 1, tw, 1, '#7fe0b0');
        for (let b = 0; b < 3; b++) { const bh = 1 + Math.floor((Math.sin(t / 110 + b * 1.7) + 1) * (big ? 2 : 1.2)); rect(ctx, gx + tw - 5 + b * 2, gy + th - 1 - bh, 1, bh, '#7fe0b0'); }
      }
    });
  } else {
    const day = weather ? weather.isDay : true;
    rect(ctx, 2, 2, w - 4, h - 5, day ? '#3b6ea8' : '#1a2a3a');
    if (weather) {
      weatherIcon(ctx, weather.kind, 4, 3, day, t);
      const txt = `${Math.round(weather.temp)}`;
      const tx = 20;
      tinyText(ctx, txt, tx, 6, '#ffffff');
      const ex = tx + txt.length * 4;
      rect(ctx, ex, 6, 2, 2, '#ffffff'); // degree sign
      tinyText(ctx, weather.unit === 'C' ? 'C' : 'F', ex + 3, 6, '#ffffff');
    } else {
      weatherIcon(ctx, 'partly', 4, 3, true, t);
      tinyText(ctx, '--', 22, 6, '#ffffff');
    }
  }
  rect(ctx, 0, h - 3, w, 3, '#2f3542');
  px(ctx, w - 4, h - 2, '#7fe0b0');
}

/** A little speech bubble with "..." for people talking in the meeting (11 x 9). */
export function drawChatBubble(ctx) {
  rect(ctx, 1, 0, 9, 1, '#2b2131'); rect(ctx, 0, 1, 11, 5, '#2b2131'); rect(ctx, 1, 6, 9, 1, '#2b2131');
  rect(ctx, 1, 1, 9, 5, '#fffaf0');
  rect(ctx, 2, 7, 2, 1, '#2b2131'); px(ctx, 2, 8, '#2b2131');
  [3, 5, 7].forEach((x) => px(ctx, x, 3, '#2b2131'));
}

/** A snack bowl that appears on the desk of someone eating. */
export function drawBowl(ctx) {
  rect(ctx, 1, 2, 8, 1, '#f4efe4'); rect(ctx, 0, 3, 10, 3, '#e2574c'); rect(ctx, 1, 6, 8, 1, '#b8302a');
  px(ctx, 3, 1, '#f2cf4a'); px(ctx, 5, 1, '#6dbb5c'); px(ctx, 6, 2, '#f2cf4a');
  rect(ctx, 8, 0, 1, 3, '#8a5a34'); rect(ctx, 9, 0, 1, 3, '#8a5a34');
}

/** Bowl position for someone eating at a desk. */
export function bowlSpot(desk) {
  if (desk.kind === 'open') return [desk.x + desk.w / 2 + 12, desk.y + 6];
  if (desk.kind === 'tall') return [desk.x + 4, desk.y + 30];
  if (desk.kind === 'cubeTop') return [desk.x0 + 38, 98];
  return [desk.x0 + 30, 188];
}
