// Room 439, drawn from Xin's hand-drawn floor plan. Everything is in "room pixels"
// (480 x 288); the game scales it up crisply. The whole floor is carpet.
//
// Top wall, left to right: window with a small cactus, computer desk, coffee counter (with a
// little fridge under it), a small black cabinet, the door with the 439 sign, the whiteboard
// (mounted on the wall above Parker's small cubicle) and 3 cubicles.
// Left: the computer workstation (two short columns facing each other, no dividers), then a
// cubicle wall. Middle: round table with 4 chairs, the potted plant right beside Xin's desk,
// then Xin's and Ashley's desks near the window (Ashley's is right up against the cubicles).
// Bottom wall: a window and the TV behind Ashley.
// Right: 3 top cubicles, a wide hallway, 3 bottom cubicles, all the same size, mirrored,
// each with a way in beside its desk.
import { rect, px, shade, rng, drawSprite, tinyText, tinyWidth, makeCanvas, outlined, readPixels } from './pixel.js';
import { decoScaled, mapPlacements } from './decor.js';

export const ROOM_W = 480;
export const ROOM_H = 288;
export const CLOCK_POS = { x: 57, y: 6 }; // top-left of the 17x17 wall clock
export const TV_POS = { x: 221, y: 264 }; // top-left of the 44x22 TV, behind Ashley
// the bottom wall's windows, [x, width]: one on the left (ending before the TV, which has a
// plain stretch of wall to itself) and the long strip under the bottom cubicles
const WINDOWS = [[118, 92], [274, 194]];
export const TABLE = { x: 138, y: 142 }; // centre of the round table: close to the workstation's cubicle wall (its left chair just clears it)
export const TABLE_SPRITE = { x: TABLE.x - 18, y: TABLE.y - 13, w: 37, h: 28, depthY: TABLE.y + 4 }; // drawn between the people around it
// the whiteboard on the wall above Parker's cubicle; board = the white part, 1 room pixel per board pixel
export const WHITEBOARD = { x: 222, y: 6, w: 54, h: 33, board: { x: 224, y: 8, w: 50, h: 26 } };
// top wall: the coffee counter (with a little fridge under it), a small cabinet, then the door
const COFFEE_X = 76, COFFEE_W = 70, CABINET = { x: 150, w: 18, h: 50 }, DOOR_X = 172;

const C = {
  wall: '#efe2c9', wallD: '#e3d3b6', trim: '#7a5a44', base: '#8f6d52',
  // the real carpet: warm grey tiles with a fine striated weave, laid in alternating directions
  carpet: '#a9a89c', carpetD: '#a2a195', carpetL: '#b7b6ab', carpetS: '#919084',
  carpetR: '#9a998d', carpetR2: '#b1b0a4', // the striation lines
  // cubicle partitions: oatmeal fabric
  part: '#d9c9a8', partTop: '#efe4cc', partD: '#b9a682', partDot: '#cbb995',
  desk: '#c99a68', deskL: '#ddb383', deskD: '#9f7249', leg: '#6d4d33',
  mon: '#2f3542', key: '#e7e7e7', keyD: '#bdbdbd',
  chair: '#3d4b66', chairL: '#5a6b8a', chairD: '#2c374d', chairM: '#4a5a78', metal: '#2a2f3a',
  ws: '#6e737b', wsL: '#868b93', wsD: '#52565d', // the workstation's desks: dark slate grey
  glass: '#9fd6f2', glassL: '#d8f1ff',
  outer: '#4e3c30',
};

// ---- desks. seat = where the sitter's feet go; view = which way they face on screen.
// The ids stay the same as before so existing saves keep their desks.
// Every desk is the same size: 46 wide, 15 deep (Parker's runs up-down: 18 x 46).
// Everyone sits facing their desk with the chair pulled in close.
export const DESK_W = 46, DESK_D = 15, DESK_FACE = 5;
// For the chairs seen from behind (Xin's, Ashley's and the bottom row's): CHAIR_GAP = the floor
// showing between the desk's front edge and the top of the chair back. Smaller = closer.
// seatY(desk top, desk depth) = where the sitter's feet are (the chair back is drawn 10 above it).
export const CHAIR_GAP = 3;
const seatY = (deskY, depth = DESK_D) => deskY + depth + DESK_FACE + CHAIR_GAP + 10;
// Cubicles: 3 along the top and 3 along the bottom window, a carpeted hallway between them.
// In both rows the desk is on the hallway side: top-row people face down toward the hallway
// (their desk is in front of them), bottom-row people face up toward it.
// Each cubicle is wide enough for its desk plus a way in beside it just wide enough for one
// person (18, a character's width). The last one ends at the right wall.
export const CUBE_W = 68;
export const CUBE_X = (i) => 472 - CUBE_W * (3 - i);
export const CUBE_DESK_W = DESK_W;
export const CUBE_IN = 2; // a top cubicle's desk starts right where its left divider ends (no gap)
// the bottom cubicles are the other way round: the way in (and the sliding door) on the left,
// the desk right up against the right divider
export const BOT_IN = CUBE_W - 2 - DESK_W;
// The two rows meet halfway: a little floor behind the top-row chairs, the bottom row a bit
// up from the window, and a narrow hallway between them (like the real one).
// Every desk is right up against its cubicle panel: the top row's panel stands just in front
// of the desk (covering its front edge), the bottom row's panel just behind it.
export const TOP_DESK_Y = 100, BOT_DESK_Y = 178; // the cubicle desks' top edges
export const HALL = { y: TOP_DESK_Y + 33, h: 30 }; // the narrow hallway between the rows: the top panels end at y, the bottom ones start about h below
const BACK_PANEL_DY = 9; // a back panel's y above the desk it stands behind (so its face ends at the desk)
// Parker's cubicle, between the door and the top row: smaller and shorter than the others.
// x0 = its left wall, x1 = its right wall (the first top cubicle's), y1 = where its front
// panel is (the way in is on the right of that panel).
// It starts a few pixels after the door frame (a small strip of wall between them), with room
// behind his chair to get in and out.
export const PARKER_CUBE = { x0: DOOR_X + 36, x1: CUBE_X(0) - 2, y1: 108 };
// Ashley's desk runs right up to the first bottom cubicle's wall (no gap); Xin's is just left of it.
export const OPEN_W = 56, OPEN_D = DESK_D + 3; // Xin's & Ashley's desks: a bit bigger than the cubicle desks
const ASHLEY_X = CUBE_X(0) - 2 - OPEN_W;
// The long processing table in front of Xin's and Ashley's desks (on the door side of their
// panel), where TC laptops wait to be processed. y = its top edge; it ends against the panel.
// (A placeholder for now: boxed laptops and parts.)
const PROC_TABLE = { d: 12, face: 4 }; // (its x, y and length are worked out when drawing: it runs the whole length of the panel)
export const DESKS = [
  { id: 'xin', label: 'Desk by the plant (faces the door)', kind: 'open', x: ASHLEY_X - OPEN_W - 4, y: 206, w: OPEN_W, seat: { x: ASHLEY_X - OPEN_W - 4 + OPEN_W / 2, y: seatY(206, OPEN_D), view: 'back' } },
  { id: 'ashley', label: 'Desk by the cubicles (faces the door)', kind: 'open', x: ASHLEY_X, y: 206, w: OPEN_W, seat: { x: ASHLEY_X + OPEN_W / 2, y: seatY(206, OPEN_D), view: 'back' } },
  { id: 'parker', label: "Parker's cubicle, under the whiteboard", kind: 'tall', x: PARKER_CUBE.x0 + 4, y: 48, w: 18, h: DESK_W, seat: { x: PARKER_CUBE.x0 + 28, y: 88, view: 'side' } }, // against the top wall; the chair pulled right up to it
  ...[0, 1, 2].map((i) => ({ id: `top${i + 1}`, label: `Top cubicle ${i + 1}`, kind: 'cubeTop', x0: CUBE_X(i), seat: { x: CUBE_X(i) + CUBE_IN + DESK_W / 2, y: TOP_DESK_Y + 2, view: 'front' } })),
  ...[0, 1, 2].map((i) => ({ id: `bot${i + 1}`, label: `Window cubicle ${i + 1}`, kind: 'cubeBot', x0: CUBE_X(i), seat: { x: CUBE_X(i) + BOT_IN + DESK_W / 2, y: seatY(BOT_DESK_Y), view: 'back' } })),
];
export const deskById = (id) => DESKS.find((d) => d.id === id);

// The computer workstation: two columns facing each other down the left side, kept short
// so there is room to stand at the coffee counter. Three seats each, no dividers.
// The aisle between the columns is just wide enough for the two rows of stools.
// the left column's back is against the room's left wall, the right column's against the partition
const WS_COL1_X = 6, WS_COL2_X = 70, WS_W = 20, WS_TOP = 98, WS_BAY = 58;
const PARTITION_X = WS_COL2_X + WS_W; // the tall cubicle wall just right of the workstation
const WS_SEAT_Y = [0, 1, 2].map((i) => WS_TOP + i * WS_BAY + 44);
export const STATIONS = [
  ...WS_SEAT_Y.map((y, i) => ({ id: `ws${i + 1}`, seat: { x: WS_COL1_X + WS_W + 8, y, view: 'side' } })),
  ...WS_SEAT_Y.map((y, i) => ({ id: `ws${i + 4}`, seat: { x: WS_COL2_X - 8, y, view: 'side', flip: true } })),
];

// Where people in a meeting gather: the 4 chairs at the round table, then standing beside it.
export const MEETING_SPOTS = [
  { x: TABLE.x, y: TABLE.y - 4, view: 'front' }, // the far chair, pulled right up to the table
  { x: TABLE.x, y: TABLE.y + 26, view: 'back' },
  { x: TABLE.x - 22, y: TABLE.y + 8, view: 'side', flip: true },
  { x: TABLE.x + 22, y: TABLE.y + 8, view: 'side' },
  { x: TABLE.x + 40, y: TABLE.y + 4, view: 'side', stand: true },
  { x: TABLE.x + 42, y: TABLE.y + 24, view: 'front', stand: true }, // (just clear of the processing table)
];
// The Tuesday Teams meeting: everyone in the office gathers in front of Xin's and Ashley's desks
// (on the far side of the processing table), standing and facing the TV (down, so we see their
// faces). Nobody stands down by the TV itself. Filled in order: the front row, the second row,
// then beside the round table, then a back row.
export const TV_GATHER_SPOTS = [
  ...[182, 200, 218, 236, 254].map((x) => ({ x, y: 168, view: 'front', stand: true })), // right behind the processing table
  ...[191, 209, 227, 245].map((x) => ({ x, y: 154, view: 'front', stand: true })),
  ...[[116, 174], [160, 176], [104, 150]].map(([x, y]) => ({ x, y, view: 'front', stand: true })), // beside the round table
  ...[200, 218, 236, 254].map((x) => ({ x, y: 140, view: 'front', stand: true })), // a back row
];
// Standing spots at the coffee counter (2, by the machine). Anyone else is in the queue for it,
// waiting where they are (nobody stands in a queue).
export const COFFEE_SPOTS = [{ x: 96, y: 80, view: 'back' }, { x: 118, y: 80, view: 'back' }, { x: 140, y: 80, view: 'back' }];
// top-left of the alocasia (20 x 29) standing right beside Xin's desk, against the panel's end
// the black drawer cabinet right beside Xin's desk, with the plant standing on it
// (flush against the left end of Xin's cubicle wall, its top lined up with Xin's desk top)
const PLANT_CAB = { x: deskById('xin').x - 2 - 17, y: deskById('xin').y, w: 17, d: 12, face: 14 }; // a small one
export const PLANT_POS = { x: PLANT_CAB.x - 2, y: PLANT_CAB.y + 8 - 29 }; // (the plant, 20 wide, centred on it) // the pot sits on the cabinet's top (29 = the plant's height)
/**
 * The plants you can water (click one): box = where to click on the map, spot = where the one
 * watering it stands. The spider plant sits on the round table (drawn by the game, see SPIDER).
 */
export const SPIDER = { x: TABLE.x + 1, y: TABLE.y - 14 }; // top-left of the spider plant (outlined, 17 x 15)
export const PLANTS = [
  { id: 'alocasia', name: 'Alocasia', icon: '🪴', where: "on the cabinet beside Xin's desk", box: { x: PLANT_POS.x, y: PLANT_POS.y, w: 20, h: 29 }, spot: { x: PLANT_POS.x + 10, y: PLANT_POS.y - 3, view: 'front', stand: true } },
  { id: 'cactus', name: 'Window cactus', icon: '🌵', where: 'on the sill of the small window', box: { x: 22, y: 22, w: 12, h: 14 }, spot: { x: 23, y: 62, view: 'back', stand: true } },
  { id: 'spider', name: 'Spider plant', icon: '🌿', where: 'on the round table', box: { x: SPIDER.x, y: SPIDER.y, w: 17, h: 15 }, spot: { x: TABLE.x + 40, y: TABLE.y + 4, view: 'side', stand: true } },
];
export const plantById = (id) => PLANTS.find((pl) => pl.id === id);
// The AD Workstation: the small computer desk by the window (top left), one stool. box = where
// to click; seat = where its one sitter sits on the stool, back to us, facing the screen.
export const AD_DESK = {
  box: { x: 40, y: 26, w: 34, h: 28 }, seat: { x: 57, y: 66, view: 'back' },
};
// the small window with the cactus (top left): click it to stand there philosophizing life
// (the cactus itself is its own click area, for watering). spot = where they stand, looking out.
export const WINDOW_BOX = { x: 7, y: 6, w: 32, h: 31 };
export const WINDOW_SPOT = { x: 23, y: 62, view: 'back', stand: true };
// the computer workstation, from the left wall to the partition (click it to work there)
export const STATION_BOX = { x: 6, y: WS_TOP - 8, w: PARTITION_X - 6, h: ROOM_H - 10 - (WS_TOP - 8) };
// the door with the 439 sign (click it to step out)
export const DOOR_BOX = { x: DOOR_X - 3, y: 4, w: 34, h: 44 };
// the watering can's home: on the floor under the small window (top left). Outlined, 11 x 9.
export const CAN_HOME = { x: 8, y: 52, w: 11, h: 9 };
// the coffee counter, clickable to make a coffee (the mini game), and where you stand to make it
export const COFFEE_BOX = { x: COFFEE_X - 2, y: 6, w: COFFEE_W + 4, h: 58 };

/** The green watering can (spout to the right), outlined: 11 x 9. */
export function wateringCanCanvas() {
  const c = makeCanvas(9, 7);
  drawSprite(c.getContext('2d'), {
    palette: { g: '#4f9a6a', G: '#79c495', h: '#3a3f4b', d: '#2f6b48' },
    rows: ['..hhh....', '.h...h...', '.ggggg..g', '.gGGgg.g.', '.gGggggg.', '.ggggg...', '..ddd....'],
  }, 0, 0);
  return outlined(c);
}

// ---------------------------------------------------------------- decorations on the map
/**
 * Draw a desk's decorations on the map: all of them, where they sit up close, shrunk to the
 * desk's size; see mapPlacements in decor.js.
 * layer: 'bg' or 'fg' (spots marked as in front of people). slots: which kinds.
 */
function decorate(ctx, d, items, layer, slots = ['wall', 'floor', 'desk']) {
  if (!items || !items.length) return;
  mapPlacements(d, items)
    .filter((m) => slots.includes(m.def.slot) && (layer === 'fg') === !!m.fg)
    .forEach((m) => {
      const mini = decoScaled(m.def, m.s);
      ctx.drawImage(mini, Math.round(m.x - mini.width / 2), Math.round(m.y - mini.height + 1));
    });
}

// ---------------------------------------------------------------- pieces
/**
 * A cubicle's sliding door in mosaic glass, slid partly open across the way in: an aluminium
 * frame around little frosted glass tiles, on a track along the floor. x = the door's left
 * edge, y = the panel's y (the door is as tall as the panel), w = its width; trackW = how
 * long the track is.
 */
function slidingDoor(ctx, x, y, w, trackW, handleLeft = false) {
  const t = y - PANEL_UP - 2, h = 9 + PANEL_UP + 2;
  rect(ctx, x, y + 8, trackW, 1, '#7d858e'); // the track
  rect(ctx, x, t, w, h, '#9aa4ad'); rect(ctx, x, t, w, 1, '#c0c6ce'); // the frame
  const tiles = ['#d6e8ee', '#bcd5df', '#e8f2f5', '#c9dee6', '#a9c8d4'];
  const r = rng(x * 31 + y);
  for (let j = t + 1; j < t + h - 1; j += 2) for (let i = x + 1; i < x + w - 1; i += 2) rect(ctx, i, j, Math.min(2, x + w - 1 - i), Math.min(2, t + h - 1 - j), tiles[Math.floor(r() * tiles.length)]);
  rect(ctx, handleLeft ? x + 1 : x + w - 2, t + Math.floor(h / 2) - 1, 1, 3, '#59606e'); // the handle (on the side it closes toward)
}
const DOOR_W = 12; // the sliding door, open: it covers the end of the panel and part of the way in
/** Where to click a cubicle's sliding door (open or shut), or null if that desk has none. */
export function doorBox(d) {
  if (d.kind === 'cubeTop') { const y = HALL.y - 10; return { x: d.x0 + DESK_W - 2, y: y - PANEL_UP - 2, w: 22, h: 9 + PANEL_UP + 2 }; }
  if (d.kind === 'cubeBot') { const y = BOT_DESK_Y - BACK_PANEL_DY; return { x: d.x0 + 2, y: y - PANEL_UP - 2, w: 22, h: 9 + PANEL_UP + 2 }; }
  return null;
}
/**
 * A cubicle's sliding door on its panel at (x0, y): open, or slid shut across the whole way in.
 * The top row's way in is on the right of the desk; left = the bottom row's, on the left.
 */
function cubeDoor(ctx, x0, y, closed, left = false) {
  const track = CUBE_W - DESK_W - 2, gap = CUBE_W - DESK_W - 4;
  if (left) { // the way in runs from the left divider to the desk's panel
    if (closed) slidingDoor(ctx, x0 + 2, y, gap, track - 4, true);
    else { rect(ctx, x0 + 2, y + 8, track, 1, '#7d858e'); slidingDoor(ctx, x0 + BOT_IN + 4 - DOOR_W, y, DOOR_W, 0, true); } // (its track runs from the divider)
    return;
  }
  if (closed) slidingDoor(ctx, x0 + 2 + DESK_W, y, gap, track - 4);
  else slidingDoor(ctx, x0 + 2 + DESK_W - 4, y, DOOR_W, track);
}
const PANEL_UP = 4; // how much taller the cubicle panels stand above y (their face is 13 tall)
function hPanel(ctx, x, y, w) { // cubicle wall running left-right; its face ends at y + 9 and rises PANEL_UP above y
  const t = y - PANEL_UP;
  rect(ctx, x, t - 2, w, 2, C.partTop);
  rect(ctx, x, t, w, 9 + PANEL_UP, C.part);
  for (let i = x + 1; i < x + w; i += 3) for (let j = t + 3; j < y + 7; j += 6) px(ctx, i, j + ((i >> 1) % 2) * 3, C.partDot);
  rect(ctx, x, y + 8, w, 1, C.partD);
}
function vPanel(ctx, x, y, h) { // cubicle wall running up-down, seen from above
  rect(ctx, x, y, 4, h, C.part);
  rect(ctx, x, y, 1, h, C.partTop);
  rect(ctx, x + 3, y, 1, h, C.partD);
  rect(ctx, x, y + h, 4, 8, C.partD);
  rect(ctx, x, y + h, 1, 8, C.part);
}
function monitorFront(ctx, x, y, w = 18) {
  rect(ctx, x, y, w, 12, C.mon);
  rect(ctx, x + 1, y + 1, w - 2, 9, '#1f2a36');
  const r = rng(x * 7 + y);
  for (let j = 0; j < 4; j++) {
    const cols = ['#7fe0b0', '#f2cf4a', '#8fb8ff', '#f29c9c'];
    rect(ctx, x + 2 + (j % 2) * 2, y + 2 + j * 2, Math.min(w - 6, 4 + Math.floor(r() * 9)), 1, cols[Math.floor(r() * 4)]);
  }
  const m = x + Math.floor(w / 2);
  rect(ctx, m - 1, y + 12, 2, 2, C.mon);
  rect(ctx, m - 4, y + 14, 8, 1, C.mon);
}
function monitorBack(ctx, x, y, w = 16) { // a monitor seen from behind: grey shell, vents, stand
  rect(ctx, x, y, w, 10, '#7b8392');
  rect(ctx, x, y, w, 1, '#949cab');
  rect(ctx, x + w - 1, y, 1, 10, '#646b78');
  const m = x + Math.floor(w / 2);
  for (let i = 0; i < 3; i++) rect(ctx, m - 3 + i * 2, y + 3, 1, 3, '#646b78');
  rect(ctx, m - 1, y + 10, 2, 2, '#646b78');
  rect(ctx, m - 4, y + 12, 8, 1, '#646b78');
}
function keyboard(ctx, x, y) {
  rect(ctx, x, y, 14, 4, C.key);
  for (let i = 1; i < 13; i += 2) px(ctx, x + i, y + 1, C.keyD);
  for (let i = 2; i < 12; i += 2) px(ctx, x + i, y + 2, C.keyD);
  rect(ctx, x + 17, y + 1, 3, 3, C.key); px(ctx, x + 18, y + 1, C.keyD);
}
function deskTop(ctx, x, y, w, h = DESK_D, face = DESK_FACE) {
  rect(ctx, x, y, w, h, C.desk);
  rect(ctx, x, y, w, 1, C.deskL);
  rect(ctx, x, y + h, w, face, C.deskD);
  rect(ctx, x, y + h, w, 1, shade(C.deskD, -0.15));
  rect(ctx, x + 2, y + h + face, 2, 3, C.leg);
  rect(ctx, x + w - 4, y + h + face, 2, 3, C.leg);
}
/** An office chair seen from behind (the sitter faces away from us). y = top of the backrest. */
export function chairBack(ctx, cx, y) {
  rect(ctx, cx - 6, y, 12, 1, C.chairL);
  rect(ctx, cx - 7, y + 1, 14, 9, C.chair);
  rect(ctx, cx - 7, y + 1, 1, 9, C.chairL);
  rect(ctx, cx - 1, y + 2, 2, 7, C.chairD); // the seam down the back
  rect(ctx, cx - 6, y + 10, 12, 1, C.chairD);
  rect(ctx, cx - 1, y + 11, 2, 3, C.metal);
  rect(ctx, cx - 6, y + 14, 12, 1, C.metal);
  px(ctx, cx - 6, y + 15, C.metal); px(ctx, cx + 5, y + 15, C.metal);
}
/** An office chair seen from the front, behind whoever sits in it: padded back, seat, wheels. */
function chairFront(ctx, cx, y) {
  rect(ctx, cx - 5, y, 10, 1, C.chairL);
  rect(ctx, cx - 6, y + 1, 12, 9, C.chair);
  rect(ctx, cx - 4, y + 2, 8, 6, C.chairM); // cushion
  rect(ctx, cx - 4, y + 2, 8, 1, C.chairL);
  rect(ctx, cx - 8, y + 10, 16, 3, C.chairL); // seat
  rect(ctx, cx - 8, y + 13, 16, 1, C.chairD);
  rect(ctx, cx - 9, y + 8, 2, 4, C.chairD); rect(ctx, cx + 7, y + 8, 2, 4, C.chairD); // arm rests
  rect(ctx, cx - 1, y + 14, 2, 3, C.metal);
  rect(ctx, cx - 6, y + 17, 12, 1, C.metal);
  px(ctx, cx - 6, y + 18, C.metal); px(ctx, cx + 5, y + 18, C.metal); px(ctx, cx, y + 18, C.metal);
}
function chairSide(ctx, x, y, flip) { // chair seen from the side; back on the right unless flip
  const bx = flip ? x - 12 : x + 8;
  rect(ctx, bx, y, 4, 15, C.chair);
  rect(ctx, bx, y, 4, 1, C.chairL);
  rect(ctx, flip ? x - 10 : x - 4, y + 14, 14, 3, C.chairL);
  rect(ctx, flip ? x - 10 : x - 4, y + 17, 14, 1, C.chairD);
  rect(ctx, flip ? x - 4 : x + 2, y + 18, 2, 4, C.metal);
  rect(ctx, flip ? x - 9 : x - 3, y + 22, 12, 1, C.metal);
}

// Stools (no backs) have dark khaki seats on a dark metal post.
const STOOL = { seat: '#9c8a5c', top: '#b5a274', under: '#7d6d45' };
/** A stool seen from the side: a round padded seat on one post with a foot ring. Same spot as chairSide. */
function stool(ctx, x, y, flip) {
  const cx = flip ? x - 3 : x + 3; // under the sitter
  rect(ctx, cx - 6, y + 13, 12, 4, STOOL.seat); rect(ctx, cx - 6, y + 13, 12, 1, STOOL.top); rect(ctx, cx - 6, y + 16, 12, 1, STOOL.under); // the seat
  rect(ctx, cx - 1, y + 17, 2, 5, C.metal); // the post
  rect(ctx, cx - 4, y + 19, 8, 1, '#59606e'); // the foot ring
  rect(ctx, cx - 5, y + 22, 10, 1, C.metal); // the base
}
/** A stool seen from the front or back. Same spot as chairFront (y = where its back would start). */
function stoolFront(ctx, cx, y) {
  rect(ctx, cx - 6, y + 10, 12, 4, STOOL.seat); rect(ctx, cx - 6, y + 10, 12, 1, STOOL.top); rect(ctx, cx - 6, y + 13, 12, 1, STOOL.under); // the seat
  rect(ctx, cx - 1, y + 14, 2, 6, C.metal); // the post
  rect(ctx, cx - 4, y + 16, 8, 1, '#59606e'); // the foot ring
  rect(ctx, cx - 5, y + 19, 10, 1, C.metal); // the base
}

// The potted plant beside Xin's desk: an alocasia (elephant ear). Big arrow-shaped leaves,
// dark green with pale veins, on long stems from a small terracotta pot.
export const PLANT_W = 20, PLANT_H = 29; // its size, outline included
const ALOCASIA_LEAVES = [ // stem base (bx, by), leaf tip (tx, ty), half-width; back leaves first
  { bx: 9, by: 20, tx: 1, ty: 12, hw: 2.5 }, { bx: 10, by: 20, tx: 18, ty: 11, hw: 2.5 },
  { bx: 9, by: 19, tx: 3, ty: 2, hw: 3.5 }, { bx: 10, by: 19, tx: 16, ty: 3, hw: 3.5 },
  { bx: 9.5, by: 19, tx: 9.5, ty: 0, hw: 3 },
];
function alocasiaCanvas() {
  const c = makeCanvas(PLANT_W - 2, PLANT_H - 2);
  const g = c.getContext('2d');
  for (const L of ALOCASIA_LEAVES) {
    const sx = L.bx + (L.tx - L.bx) * 0.45, sy = L.by + (L.ty - L.by) * 0.45; // where the leaf starts
    for (let t = 0; t <= 1; t += 0.05) px(g, Math.round(L.bx + (sx - L.bx) * t), Math.round(L.by + (sy - L.by) * t), '#6f9a4a'); // the stem
    const len = Math.hypot(L.tx - sx, L.ty - sy), nx = -(L.ty - sy) / len, ny = (L.tx - sx) / len;
    for (let s = 0; s <= 1; s += 0.5 / len) {
      const cx = sx + (L.tx - sx) * s, cy = sy + (L.ty - sy) * s;
      const w = L.hw * (s < 0.2 ? 0.6 + 2 * s : (1 - s) / 0.8); // widest near the base: an arrowhead
      for (let k = -w; k <= w; k += 0.5) {
        const col = Math.abs(k) < 0.6 ? '#b5e3bd' : Math.abs(k) > w - 1 ? '#1f5a2e' : '#2f7a3f';
        px(g, Math.round(cx + nx * k), Math.round(cy + ny * k), col);
      }
    }
  }
  // the pot
  rect(g, 4, 20, 11, 2, '#dc8a5e'); rect(g, 4, 20, 11, 1, '#eaa47c');
  rect(g, 5, 22, 9, 5, '#c46a46'); rect(g, 11, 22, 2, 5, '#a9573a'); rect(g, 6, 26, 7, 1, '#9c4e34');
  return c;
}
const CACTUS = {
  palette: { g: '#5fa35a', G: '#3f7a45', f: '#ec8fb8', p: '#c46a46', P: '#9c4e34' },
  rows: ['..f..', '.ggg.', 'gGgGg', 'g.gGg', '..gg.', '.ppp.', '.pPp.'],
};

/** Carpet tiles, shared with the cubicle close-up so both look the same. */
export function carpet(ctx, x, y, w, h, seed = 1) {
  rect(ctx, x, y, w, h, C.carpet);
  for (let j = 0; j < h; j += 12) for (let i = 0; i < w; i += 12) {
    const tw = Math.min(12, w - i), th = Math.min(12, h - j);
    const across = ((Math.floor((x + i) / 12) + Math.floor((y + j) / 12)) % 2) === 0;
    if (across) rect(ctx, x + i, y + j, tw, th, C.carpetD);
    // the striations: rows on one tile, columns on the next
    for (let s = 1; s < (across ? th : tw); s += 3) {
      if (across) rect(ctx, x + i, y + j + s, tw, 1, C.carpetR); else rect(ctx, x + i + s, y + j, 1, th, C.carpetR2);
    }
  }
  const r = rng(seed);
  for (let k = 0; k < (w * h) / 30; k++) px(ctx, x + Math.floor(r() * w), y + Math.floor(r() * h), r() < 0.5 ? C.carpetL : C.carpetS);
}
export const CARPET = C;

/** The workstation's floor: pale grey polished vinyl tiles, faint seams, shiny highlights. */
function textileFloor(ctx, x, y, w, h) {
  const T = 24; // tile size
  rect(ctx, x, y, w, h, '#d8d8d2');
  const r = rng(91);
  for (let k = 0; k < (w * h) / 14; k++) px(ctx, x + Math.floor(r() * w), y + Math.floor(r() * h), r() < 0.5 ? '#cdccc5' : '#e2e2dc'); // faint mottling
  for (let j = T; j < h; j += T) rect(ctx, x, y + j, w, 1, '#c3c2bb'); // the seams
  for (let i = T - (x % T); i < w; i += T) rect(ctx, x + i, y, 1, h, '#c3c2bb');
  // ceiling lights reflected in the polish: soft bright streaks
  ctx.globalAlpha = 0.55;
  for (let j = 14; j < h - 4; j += 46) {
    const sx = x + 4 + Math.floor(r() * Math.max(1, w - 22));
    rect(ctx, sx, y + j, 14, 2, '#ffffff'); rect(ctx, sx + 3, y + j + 2, 8, 1, '#ffffff');
  }
  ctx.globalAlpha = 1;
  rect(ctx, x, y, w, 1, '#b5b4ad'); // where it meets the carpet
}

// ---------------------------------------------------------------- the room
/**
 * The room behind everyone. sky: the weather the windows show. isClosed(deskId): is that
 * cubicle's sliding door shut (its owner is working or on a food break at their desk)?
 */
export function drawRoomBG(ctx, decorOf = () => [], sky = skyOf(null), isClosed = () => false, plantStage = () => 'ok') { // plantStage(id): how each plant is doing
  // the floor: carpet everywhere
  carpet(ctx, 0, 48, ROOM_W, ROOM_H - 48, 439);

  // the computer workstation's floor: speckled beige, from the wall to the partition
  textileFloor(ctx, 6, WS_TOP - 8, PARTITION_X - 6, ROOM_H - 10 - (WS_TOP - 8));

  // (the hallway between the two rows of cubicles is plain carpet, like the rest of the floor)
  const hx = CUBE_X(0), hw = ROOM_W - 6 - hx;

  // window light on the floor: sunshine on a clear day, faint when overcast, none at night
  ctx.globalAlpha = !sky.day ? 0 : OVERCAST.includes(sky.kind) ? 0.05 : 0.14;
  WINDOWS.slice(0, -1).forEach(([x, w]) => rect(ctx, x, 252, w, 26, '#fff6c8'));
  rect(ctx, hx, 258, hw, 20, '#fff6c8');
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
  wallWindowWithCactus(ctx, sky, plantStage('cactus'));
  computerDesk(ctx);
  coffeeStation(ctx); // with the little fridge under the counter
  tallCabinet(ctx);
  door(ctx);
  // the "439 TC" plate on the door (the only 439 sign in the room)
  rect(ctx, DOOR_X + 7, 29, 14, 13, '#2f3542'); rect(ctx, DOOR_X + 7, 29, 14, 1, '#59606e');
  tinyText(ctx, '439', DOOR_X + 8, 31, '#f4efe4');
  tinyText(ctx, 'TC', DOOR_X + 10, 37, '#f2cf4a');

  // ---- the computer workstation
  wsColumn(ctx, WS_COL1_X, true, true, 'win'); // the left column: Windows PCs
  wsColumn(ctx, WS_COL2_X, false, false, 'mac'); // the right column: Macs
  STATIONS.forEach((s) => stool(ctx, s.seat.x, s.seat.y - 22, !!s.seat.flip)); // the workstation has stools, not office chairs

  // ---- cubicle wall between the workstation and the middle of the room
  vPanel(ctx, PARTITION_X, 92, 178);

  // ---- round table chairs (the table itself is drawn in the game, between the people)
  // (stools, not office chairs; the one nearest us stands under whoever sits on it)
  stoolFront(ctx, TABLE.x, TABLE.y - 30);
  stool(ctx, TABLE.x - 22, TABLE.y - 14, true);
  stool(ctx, TABLE.x + 22, TABLE.y - 14, false);
  stoolFront(ctx, TABLE.x, TABLE.y + 26 - 19);

  // ---- the whiteboard, mounted on the wall (what's written on it is drawn by the game on top)
  drawWhiteboard(ctx, null);

  // ---- the potted plant, right beside Xin's desk
  drawerCabinet(ctx, PLANT_CAB);
  pottedPlant(ctx, PLANT_POS.x, PLANT_POS.y, plantStage('alocasia'));

  // ---- Xin's & Ashley's desks: one long desk split in two, near the window, facing the door,
  // with a low panel in front. Ashley's end is right up against the cubicles.
  const xd = deskById('xin'), ad = deskById('ashley');
  // pushed right up against Xin's & Ashley's cubicle wall, starting at its left end (Xin's end): its front edge tucks behind the panel
  // (which is drawn over it), so only its top shows, resting on the wall
  processingTable(ctx, xd.x - 2, xd.y - BACK_PANEL_DY - PANEL_UP - 2 - PROC_TABLE.d + 1, ad.x + ad.w - xd.x + 2); // as long as the wall, end to end
  hPanel(ctx, xd.x - 2, xd.y - BACK_PANEL_DY, ad.x + ad.w - xd.x + 2); // right behind both desks
  vPanel(ctx, ad.x - 4, xd.y - BACK_PANEL_DY + 2, 30);
  DESKS.filter((d) => d.kind === 'open').forEach((d) => {
    decorate(ctx, d, decorOf(d.id), 'bg', ['wall']);
    deskTop(ctx, d.x, d.y, d.w, OPEN_D);
    monitorFront(ctx, d.x + d.w / 2 - 9, d.y - 10);
    keyboard(ctx, d.x + d.w / 2 - 10, d.y + 8);
    decorate(ctx, d, decorOf(d.id), 'bg', ['desk', 'floor']);
  });

  // ---- Parker's cubicle, just past the door: the desk runs along its left wall, chair on
  // its right; its right wall is the first top cubicle's (the panel on the hallway side is
  // drawn in front, in drawRoomFG)
  const pd = deskById('parker');
  vPanel(ctx, PARKER_CUBE.x0, 44, PARKER_CUBE.y1 - 52); // its left wall, shorter than the other cubicles'
  rect(ctx, pd.x, pd.y, pd.w, pd.h, C.desk); rect(ctx, pd.x, pd.y, pd.w, 1, C.deskL);
  rect(ctx, pd.x, pd.y, pd.w, 10, C.deskL); rect(ctx, pd.x, pd.y + 10, pd.w, 1, C.deskD); // hutch shelf
  rect(ctx, pd.x, pd.y + pd.h - 14, pd.w, 1, C.deskD); // drawer line
  rect(ctx, pd.x + 8, pd.y + pd.h - 9, 6, 1, C.leg);
  rect(ctx, pd.x, pd.y + pd.h, pd.w, 6, C.deskD);
  rect(ctx, pd.x + pd.w - 6, pd.y + 18, 4, 16, C.mon); rect(ctx, pd.x + pd.w - 2, pd.y + 19, 1, 14, '#7fe0b0'); rect(ctx, pd.x + pd.w - 10, pd.y + 24, 4, 4, C.mon);
  rect(ctx, pd.x + pd.w - 6, pd.y + 36, 4, 9, C.key);
  chairSide(ctx, pd.seat.x, pd.seat.y - 22, false);
  decorate(ctx, pd, decorOf('parker'), 'bg');

  // ---- top cubicles: the desk is on the hallway side and the sitter faces down toward it
  // (the desk, its panel and what hangs on the panel are drawn in front of them, in drawRoomFG).
  [0, 1, 2, 3].forEach((i) => vPanel(ctx, CUBE_X(i) - 2, 44, HALL.y - 56));
  DESKS.filter((d) => d.kind === 'cubeTop').forEach((d) => {
    chairFront(ctx, d.seat.x, d.seat.y - 30);
    decorate(ctx, d, decorOf(d.id), 'bg', ['floor']);
  });

  // ---- bottom cubicles: the desk is against the hallway panel and the sitter faces it.
  const botTop = BOT_DESK_Y - BACK_PANEL_DY - 2 - PANEL_UP; // the dividers start level with the (taller) back panels
  [0, 1, 2, 3].forEach((i) => vPanel(ctx, CUBE_X(i) - 2, botTop, ROOM_H - 18 - botTop));
  DESKS.filter((d) => d.kind === 'cubeBot').forEach((d) => {
    const x0 = d.x0, mid = x0 + BOT_IN + DESK_W / 2;
    hPanel(ctx, x0 + BOT_IN, BOT_DESK_Y - BACK_PANEL_DY, DESK_W); // back panel, right behind the desk; the way in on the left
    decorate(ctx, d, decorOf(d.id), 'bg', ['wall']);
    cubeDoor(ctx, x0, BOT_DESK_Y - BACK_PANEL_DY, isClosed(d.id), true); // the mosaic sliding door, on the left (nothing hangs on it)
    deskTop(ctx, x0 + BOT_IN, BOT_DESK_Y, DESK_W);
    monitorFront(ctx, mid - 9, BOT_DESK_Y - 10);
    keyboard(ctx, mid - 10, BOT_DESK_Y + 8);
    decorate(ctx, d, decorOf(d.id), 'bg', ['desk', 'floor']);
  });

  // ---- bottom wall: windows, (the TV), and the long window under the cubicles
  // the windows: we're on the 4th floor, so it's all sky out there
  WINDOWS.forEach(([x, w]) => {
    skyThroughGlass(ctx, x, ROOM_H - 10, w, 8, sky);
    for (let k = x + 42; k < x + w - 4; k += 42) rect(ctx, k, ROOM_H - 10, 1, 8, C.trim);
    if (w < 64) rect(ctx, x + Math.floor(w / 2), ROOM_H - 10, 1, 8, C.trim);
    rect(ctx, x - 1, ROOM_H - 11, w + 2, 1, C.trim);
  });
}

/** The sky the windows show, from the live weather ({ kind, isDay }); clear day if unknown. */
export function skyOf(weather) {
  return { kind: (weather && weather.kind) || 'clear', day: weather && typeof weather.isDay === 'boolean' ? weather.isDay : (() => { const h = new Date().getHours(); return h >= 7 && h < 17; })() };
}
export const skyKey = (sky) => `${sky.kind}:${sky.day}`;
const OVERCAST = ['cloudy', 'fog', 'rain', 'drizzle', 'snow', 'storm'];

/**
 * Sky through a pane of glass, as it is outside right now: blue (or navy at night) when it's
 * clear, a few clouds when partly cloudy, grey and cloudy when overcast, streaks of rain or
 * flakes of snow when it's raining or snowing.
 */
function skyThroughGlass(ctx, x, y, w, h, sky = { kind: 'clear', day: true }) {
  const grey = OVERCAST.includes(sky.kind);
  const top = sky.day ? (sky.kind === 'storm' ? '#5a626e' : grey ? '#a9b4bf' : C.glass) : grey ? '#262d40' : '#1a2747';
  const low = sky.day ? (sky.kind === 'storm' ? '#737c88' : grey ? '#cfd6dc' : '#b8e3f7') : grey ? '#38405a' : '#2c3d63';
  rect(ctx, x, y, w, h, top);
  rect(ctx, x, y + h - Math.max(3, Math.round(h / 3)), w, Math.max(3, Math.round(h / 3)), low); // paler near the bottom
  const r = rng(x * 13 + y);
  if (!sky.day && !grey) for (let k = 0; k < (w * h) / 40; k++) px(ctx, x + Math.floor(r() * w), y + Math.floor(r() * (h - 2)), '#e8ecf8'); // stars
  const clouds = sky.kind === 'clear' ? 0 : sky.kind === 'partly' ? Math.max(1, Math.round(w / 18)) : Math.round(w / 7);
  const cc = !sky.day ? (grey ? '#3a4260' : '#4a5a80') : sky.kind === 'storm' ? '#4a515b' : grey ? '#e3e7ea' : '#ffffff';
  for (let k = 0; k < clouds; k++) {
    const cx = x + 1 + Math.floor(r() * (w - 8)), cy = y + 2 + Math.floor(r() * Math.max(1, h - 4));
    rect(ctx, cx, cy, 6, 1, cc); rect(ctx, cx + 1, cy - 1, 3, 1, cc);
  }
  if (sky.kind === 'snow') for (let k = 0; k < (w * h) / 10; k++) px(ctx, x + Math.floor(r() * w), y + Math.floor(r() * h), '#ffffff');
  // drizzle: fine dots. Rain: thin streaks straight down. A storm: longer muted streaks blown
  // toward the lower left (like the rain outside), and drops running down the glass.
  if (sky.kind === 'drizzle') for (let k = 0; k < (w * h) / 30; k++) px(ctx, x + Math.floor(r() * w), y + Math.floor(r() * (h - 1)), '#c9dcec');
  if (sky.kind === 'rain' || sky.kind === 'storm') {
    const storm = sky.kind === 'storm';
    const len = storm ? 4 : 3;
    const head = storm ? '#a9bccf' : '#c9dcec', tail = storm ? '#7d90a4' : '#9fbad3';
    for (let k = 0; k < (w * h) / (storm ? 14 : 18); k++) {
      const rx = x + Math.floor(r() * w), ry = y + Math.floor(r() * (h - len));
      for (let s = 0; s < len; s++) {
        const sx = rx - (storm ? s : 0);
        if (sx < x) break;
        px(ctx, sx, ry + s, s === 0 ? head : tail);
      }
    }
    // a storm: drops running down the glass, a thin trail with a bead
    if (storm) for (let k = 0; k < Math.max(2, Math.round(w / 9)); k++) {
      const dx = x + 1 + Math.floor(r() * (w - 2)), d0 = y + Math.floor(r() * (h / 2)), dl = 3 + Math.floor(r() * (h / 3));
      ctx.save(); ctx.globalAlpha = 0.45; rect(ctx, dx, d0, 1, dl, '#dfe9f2'); ctx.restore();
      if (d0 + dl < y + h) px(ctx, dx, d0 + dl, '#eef4f9');
    }
  }
  if (sky.kind === 'fog') { ctx.save(); ctx.globalAlpha = 0.45; rect(ctx, x, y, w, h, sky.day ? '#eef0f2' : '#59617a'); ctx.restore(); }
  // the glass: a light sheen along the top and a few diagonal glints
  ctx.save();
  ctx.globalAlpha = 0.35;
  rect(ctx, x, y, w, 1, C.glassL);
  for (let gx = x + 3; gx < x + w - 3; gx += 11) { px(ctx, gx, y + 5, '#ffffff'); px(ctx, gx + 1, y + 4, '#ffffff'); px(ctx, gx + 2, y + 3, '#ffffff'); }
  ctx.restore();
}

function spriteToCanvasRaw(s) {
  const c = makeCanvas(Math.max(...s.rows.map((r) => r.length)), s.rows.length);
  drawSprite(c.getContext('2d'), s, 0, 0);
  return c;
}

/**
 * The processing table (a placeholder for now): a smaller work table right up against Xin's and
 * Ashley's panel, holding packed things still in their boxes: two black laptop boxes stacked,
 * a white laptop box, and a brown shipping box, each with a yellow "to do" tag.
 */
function processingTable(ctx, x, y, w) {
  deskTop(ctx, x, y, w, PROC_TABLE.d, PROC_TABLE.face);
  const top = y + 1;
  const box = (bx, by, bw, bh, c, edge) => { rect(ctx, bx, by, bw, bh, c); rect(ctx, bx, by, bw, 1, shade(c, 0.3)); rect(ctx, bx, by + bh - 1, bw, 1, edge); };
  // two black laptop boxes, one on the other, with a white label
  box(x + 4, top + 2, 18, 8, '#2f3542', '#1d2129');
  box(x + 6, top, 18, 8, '#3a3f4b', '#23272f');
  rect(ctx, x + 9, top + 3, 6, 2, '#f4f6f8'); rect(ctx, x + 20, top + 2, 2, 3, '#f2cf4a');
  // a white laptop box
  box(x + 28, top + 1, 18, 9, '#eef0f2', '#c9ccd1');
  rect(ctx, x + 32, top + 4, 8, 1, '#c9ccd1'); rect(ctx, x + 42, top + 3, 2, 3, '#f2cf4a');
  // a brown shipping box, taped
  box(x + 51, top, 15, 10, '#c9a06a', '#a7804e');
  rect(ctx, x + 58, top, 1, 10, '#e8d2a6'); rect(ctx, x + 52, top + 6, 3, 2, '#f2cf4a');
}

/** The alocasia in its pot, outlined. (x, y) = top-left; it is PLANT_W x PLANT_H. stage: how it's doing. */
function pottedPlant(ctx, x, y, stage = 'ok') {
  ctx.drawImage(withered(outlined(alocasiaCanvas()), stage), x, y);
}

/**
 * A plant drawing as it dries out (stage: 'ok', 'thirsty', 'wilting' or 'dead'): its greens
 * fade to yellow, then brown, and it droops (squashed down toward its pot). Same size as src.
 */
const WITHER = {
  thirsty: { to: [190, 186, 84], k: 0.35, h: 1 },
  wilting: { to: [176, 140, 70], k: 0.65, h: 0.85 },
  dead: { to: [122, 92, 60], k: 0.9, h: 0.62 },
};
export function withered(src, stage = 'ok', pot = 6) { // pot: how many rows at the bottom are the pot
  const w = WITHER[stage];
  if (!w) return src;
  const tinted = makeCanvas(src.width, src.height);
  const tctx = tinted.getContext('2d');
  const data = readPixels(src);
  const img = tctx.createImageData(src.width, src.height);
  for (let i = 0; i < data.length; i += 4) {
    let [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
    if (a && g > r + 8 && g > b) { r += (w.to[0] - r) * w.k; g += (w.to[1] - g) * w.k; b += (w.to[2] - b) * w.k; } // only the leaves
    img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = a;
  }
  tctx.putImageData(img, 0, 0);
  if (w.h >= 1) return tinted;
  // drooping: squashed down onto the pot (the bottom 6 rows, the pot, stay as they are)
  const out = makeCanvas(src.width, src.height);
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = false;
  const top = src.height - pot, nh = Math.round(top * w.h);
  octx.drawImage(tinted, 0, 0, src.width, top, 0, top - nh, src.width, nh);
  octx.drawImage(tinted, 0, top, src.width, pot, 0, top, src.width, pot);
  return out;
}

/** The black drawer cabinet the plant stands on: a top, then a front with three drawers. */
function drawerCabinet(ctx, { x, y, w, d, face }) {
  rect(ctx, x, y, w, d, '#3a3f4b'); // the top
  rect(ctx, x, y, w, 1, '#59606e');
  rect(ctx, x, y + d, w, face, '#23272f'); // the front
  const dh = Math.floor((face - 2) / 3);
  for (let i = 0; i < 3; i++) {
    const dy = y + d + 1 + i * dh;
    rect(ctx, x + 1, dy, w - 2, dh - 1, '#2b2f38'); // a drawer
    rect(ctx, x + 1, dy, w - 2, 1, '#3a3f4b');
    rect(ctx, x + Math.floor(w / 2) - 3, dy + Math.floor(dh / 2), 6, 1, '#9aa4ad'); // its handle
  }
  rect(ctx, x, y + d + face, w, 2, 'rgba(0,0,0,0.18)'); // its shadow on the carpet
}

/** Things that must be drawn in front of people (chair backs, front desks). */
export function drawRoomFG(ctx, decorOf = () => [], isClosed = () => false) {
  DESKS.forEach((d) => {
    if (d.seat.view === 'back') chairBack(ctx, d.seat.x, d.seat.y - 10);
  });
  // top cubicle desks sit in front of their people, with the hallway panel in front of them
  DESKS.filter((d) => d.kind === 'cubeTop').forEach((d) => {
    const x0 = d.x0, y = TOP_DESK_Y, mid = x0 + CUBE_IN + DESK_W / 2;
    deskTop(ctx, x0 + CUBE_IN, y, DESK_W);
    monitorBack(ctx, mid - 8, y - 9);
    decorate(ctx, d, decorOf(d.id), 'fg', ['desk']);
    hPanel(ctx, x0 + 2, HALL.y - 10, DESK_W); // the panel on the hallway side, the way in on the right
    cubeDoor(ctx, x0, HALL.y - 10, isClosed(d.id)); // the mosaic sliding door
    decorate(ctx, d, decorOf(d.id), 'fg', ['wall']); // pinned on that panel, facing the sitter
  });
  // Parker's cubicle panel on the hallway side, with the way in on the right
  hPanel(ctx, PARKER_CUBE.x0, PARKER_CUBE.y1, PARKER_CUBE.x1 - PARKER_CUBE.x0 - 20); // the way in: 20 wide, on the right
  // the TV's wall brackets, mounted behind Ashley's desk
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
  // a plate of snacks (on the left: the spider plant stands on the right, drawn by the game)
  rect(ctx, cx - 12, cy - 3, 10, 4, '#f4efe4'); px(ctx, cx - 10, cy - 2, '#e2574c'); px(ctx, cx - 7, cy - 2, '#f2cf4a'); px(ctx, cx - 5, cy - 1, '#9b6a45');
}

/**
 * The spider plant on the round table: arching striped leaves spilling over a white pot, with
 * little plantlets hanging off the ends. Outlined, 17 x 15.
 */
export function spiderPlantCanvas(stage = 'ok') {
  return withered(spiderPlantRaw(), stage, 5);
}
function spiderPlantRaw() {
  const c = makeCanvas(15, 13);
  const ctx = c.getContext('2d');
  const G = '#4f9a4a', S = '#dcebb4'; // green, and the pale stripe down each leaf
  const leaves = [
    [[6, 8], [5, 7], [4, 6], [3, 5], [2, 5], [1, 6], [0, 7]],
    [[8, 8], [9, 7], [10, 6], [11, 5], [12, 5], [13, 6], [14, 7]],
    [[6, 7], [6, 6], [5, 5], [5, 4], [4, 3], [4, 2]],
    [[8, 7], [8, 6], [9, 5], [9, 4], [10, 3], [10, 2]],
    [[7, 8], [7, 7], [7, 6], [7, 5], [7, 4], [7, 3], [7, 2], [7, 1]],
    [[5, 8], [4, 8], [3, 9], [2, 10], [1, 11]],
    [[9, 8], [10, 8], [11, 9], [12, 10], [13, 11]],
  ];
  leaves.forEach((leaf) => leaf.forEach(([x, y], i) => px(ctx, x, y, i % 2 ? S : G)));
  px(ctx, 0, 8, '#6dbb5c'); px(ctx, 14, 8, '#6dbb5c'); px(ctx, 1, 12, '#6dbb5c'); px(ctx, 13, 12, '#6dbb5c'); // plantlets
  rect(ctx, 4, 9, 7, 4, '#f4efe4'); rect(ctx, 4, 9, 7, 1, '#ffffff'); rect(ctx, 5, 12, 5, 1, '#d6d0c4'); // the white pot
  return outlined(c);
}

/**
 * The whiteboard, mounted on the wall. content: a canvas or image of what's written on it,
 * exactly the board's size (one board pixel = one room pixel, so it stays sharp), or null.
 */
export function drawWhiteboard(ctx, content, ox = 0, oy = 0) {
  const { x, y, w, board: b } = WHITEBOARD;
  const X = x - ox, Y = y - oy;
  rect(ctx, X + 1, Y + 1, w, 31, 'rgba(0,0,0,0.12)'); // its shadow on the wall
  // the aluminium frame
  rect(ctx, X, Y, w, 31, '#9aa4ad'); rect(ctx, X, Y, w, 1, '#b8c0c8'); rect(ctx, X, Y + 30, w, 1, '#7d858e');
  px(ctx, X + 1, Y + 1, '#59606e'); px(ctx, X + w - 2, Y + 1, '#59606e'); // wall screws
  rect(ctx, b.x - ox, b.y - oy, b.w, b.h, '#fbfbf8');
  if (content) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(content, 0, 0, content.width, content.height, b.x - ox, b.y - oy, b.w, b.h);
    ctx.restore();
  }
  // the marker tray with an eraser and two markers
  rect(ctx, X + 4, Y + 31, w - 8, 2, '#7d858e');
  rect(ctx, X + 8, Y + 30, 5, 1, '#3a3f4b'); rect(ctx, X + 16, Y + 30, 3, 1, '#e2574c'); rect(ctx, X + 21, Y + 30, 3, 1, '#4f86d9');
}

// ---------------------------------------------------------------- wall pieces
function wallWindowWithCactus(ctx, sky, stage = 'ok') {
  const x = 10, y = 9, w = 26, h = 25;
  rect(ctx, x - 2, y - 2, w + 4, h + 4, C.trim);
  // the view outside: just sky (we're on the 4th floor), as it is right now
  skyThroughGlass(ctx, x, y, w, h, sky);
  rect(ctx, x + Math.floor(w / 2), y, 1, h, C.trim);
  rect(ctx, x - 3, y + h, w + 6, 3, '#9b7457'); // sill
  const cactus = withered(outlined(spriteToCanvasRaw(CACTUS)), stage, 3);
  ctx.drawImage(cactus, x + w - 12, y + h - cactus.height + 1);
}

function computerDesk(ctx) {
  const x = 42, w = 30; // a small desk
  monitorFront(ctx, x + 5, 28, 14);
  rect(ctx, x + 22, 32, 4, 8, '#3a3f4b'); px(ctx, x + 23, 34, '#7fe0b0'); // the tower
  deskTop(ctx, x, 40, w, 8, 5);
  keyboard(ctx, x + 3, 43);
  stoolFront(ctx, x + w / 2, 48); // a stool tucked in at it
}

function coffeeStation(ctx) {
  const x = COFFEE_X, w = COFFEE_W;
  // upper cabinets
  rect(ctx, x, 6, w, 14, '#a8774e'); rect(ctx, x, 6, w, 1, '#c39167'); rect(ctx, x, 19, w, 1, '#7d5535');
  for (let i = 0; i < 4; i++) { rect(ctx, x + 1 + i * 17, 7, 16, 12, '#b5845a'); rect(ctx, x + 1 + i * 17 + (i % 2 ? 2 : 13), 11, 1, 4, '#e8d2a6'); }
  // tiled backsplash
  rect(ctx, x, 20, w, 18, '#f4f1ea');
  for (let yy = 20; yy < 38; yy += 4) rect(ctx, x, yy, w, 1, '#ddd6c9');
  for (let yy = 20; yy < 38; yy += 4) for (let xx = x + ((yy / 4) % 2) * 3; xx < x + w; xx += 6) rect(ctx, xx, yy, 1, 4, '#ddd6c9');
  // the counter with its base cabinets on the left; on the right, right next to the black
  // cabinet, a small white two-door mini fridge with the coffee machine on top of it
  const fw = 22, fx = x + w + 2 - fw; // the fridge's left edge and width
  rect(ctx, x - 2, 38, fx - x + 2, 12, '#d9cbb2'); rect(ctx, x - 2, 38, fx - x + 2, 1, '#ece2cf');
  rect(ctx, x - 2, 50, fx - x + 2, 12, '#a8774e'); rect(ctx, x - 2, 50, fx - x + 2, 1, '#7d5535');
  for (let i = 0; i < 2; i++) { rect(ctx, x + i * 24, 52, 22, 9, '#b5845a'); rect(ctx, x + i * 24 + 10, 54, 3, 1, '#e8d2a6'); }
  miniFridge(ctx, fx, 38, fw, 26);
  // coffee machine with carafe, on the fridge
  const m = fx + 4;
  rect(ctx, m, 24, 14, 20, '#3a3f4b'); rect(ctx, m, 24, 14, 2, '#59606e');
  rect(ctx, m + 2, 27, 10, 3, '#59606e'); px(ctx, m + 11, 28, '#e2574c'); px(ctx, m + 9, 28, '#7fe0b0');
  rect(ctx, m + 3, 34, 8, 8, '#cfe6f2'); rect(ctx, m + 3, 38, 8, 4, '#6b4129'); rect(ctx, m + 3, 34, 8, 1, '#3a3f4b'); rect(ctx, m + 11, 36, 2, 3, '#3a3f4b');
  rect(ctx, m, 42, 14, 2, '#2f3542');
  // on the counter, left to right: paper cups, jars (sugar, creamer, tea), a mug tree, the kettle
  for (let k = 0; k < 4; k++) rect(ctx, x, 32 + k * 3, 5, 3, k % 2 ? '#f4efe4' : '#e8e2d6');
  [['#f4efe4', '#ffffff'], ['#f2e1c0', '#fff3d6'], ['#cde6c0', '#6dbb5c']].forEach(([c, l], i) => {
    rect(ctx, x + 7 + i * 5, 37, 4, 7, c); rect(ctx, x + 7 + i * 5, 36, 4, 1, '#9b6a45'); rect(ctx, x + 8 + i * 5, 39, 2, 2, l);
  });
  const t = x + 29; // the mug tree
  rect(ctx, t, 28, 1, 15, '#7d5535'); rect(ctx, t - 3, 43, 7, 1, '#7d5535');
  [['#e2574c', 30, -4], ['#4f86d9', 34, 2], ['#f2cf4a', 38, -4]].forEach(([c, yy, dx]) => { rect(ctx, t + dx, yy, 3, 3, c); px(ctx, t + (dx < 0 ? dx - 1 : dx + 3), yy + 1, c); });
  const k = x + 40; // the electric kettle
  rect(ctx, k, 34, 8, 8, '#d0d5db'); rect(ctx, k + 1, 33, 6, 1, '#e6e9ec'); rect(ctx, k - 2, 35, 2, 2, '#d0d5db'); rect(ctx, k + 8, 35, 2, 5, '#8c939c'); rect(ctx, k - 1, 42, 10, 2, '#3a3f4b'); px(ctx, k + 1, 39, '#4fa3e0');
  // a tiny coffee sign on the backsplash
  rect(ctx, k - 2, 22, 12, 9, '#2f3542'); rect(ctx, k + 1, 25, 5, 4, '#f4efe4'); px(ctx, k + 6, 26, '#f4efe4'); px(ctx, k + 2, 24, '#c8c8c8'); px(ctx, k + 4, 23, '#c8c8c8');
}
export const STEAM_POS = { x: COFFEE_X + COFFEE_W + 2 - 22 + 4 + 6, y: 33 }; // the coffee pot's steam starts here (on the machine, on the fridge)

/**
 * A small white two-door mini fridge (a freezer door on top, the fridge door below, handles on
 * the left), standing on the floor. (x, y) = top-left of its top surface; h runs to its feet.
 */
function miniFridge(ctx, x, y, w, h) {
  const top = 5; // the top surface, seen from above (what sits on it covers most of it)
  rect(ctx, x, y, w, top, '#f4f6f8'); rect(ctx, x, y, w, 1, '#ffffff');
  const fy = y + top, fh = h - top - 2; // the front
  rect(ctx, x, fy, w, fh, '#e9edf0');
  rect(ctx, x + w - 3, fy, 3, fh, '#cfd6dc'); // its side, in shade
  rect(ctx, x, fy, w, 1, '#c3cbd2');
  const split = fy + Math.round(fh * 0.3); // freezer above, fridge below
  rect(ctx, x, split, w - 3, 1, '#9aa4ad');
  rect(ctx, x + 2, fy + 2, 1, split - fy - 4, '#9aa4ad'); // handles
  rect(ctx, x + 2, split + 3, 1, fh - (split - fy) - 6, '#9aa4ad');
  rect(ctx, x, fy + fh - 1, w, 1, '#c3cbd2');
  rect(ctx, x + 1, fy + fh, 2, 2, '#59606e'); rect(ctx, x + w - 4, fy + fh, 2, 2, '#59606e'); // little feet
}

function tallCabinet(ctx) { // the small two-door black metal cabinet between the coffee counter and the door
  const { x, w, h } = CABINET, y = 8;
  rect(ctx, x, y, w, h, '#2b2f36'); rect(ctx, x, y, w, 1, '#5a616c'); // the steel body, a lit top edge
  rect(ctx, x, y, 1, h, '#454b55'); rect(ctx, x + w - 1, y, 1, h, '#1b1e23');
  rect(ctx, x + 1, y + 2, w / 2 - 2, h - 4, '#33383f'); rect(ctx, x + w / 2 + 1, y + 2, w / 2 - 2, h - 4, '#33383f'); // two doors
  rect(ctx, x + 1, y + 2, w / 2 - 2, 1, '#454b55'); rect(ctx, x + w / 2 + 1, y + 2, w / 2 - 2, 1, '#454b55');
  rect(ctx, x + w / 2 - 1, y + 1, 2, h - 2, '#16181c'); // the gap between the doors
  for (let k = 0; k < 3; k++) { // vent slits at the top of each door
    rect(ctx, x + 3, y + 6 + k * 2, w / 2 - 6, 1, '#1d2026');
    rect(ctx, x + w / 2 + 3, y + 6 + k * 2, w / 2 - 6, 1, '#1d2026');
  }
  rect(ctx, x + w / 2 - 3, y + 24, 1, 6, '#c0c6ce'); rect(ctx, x + w / 2 + 2, y + 24, 1, 6, '#c0c6ce'); // silver handles
  px(ctx, x + w / 2 - 3, y + 24, '#eef1f4'); px(ctx, x + w / 2 + 2, y + 24, '#eef1f4');
  rect(ctx, x + 2, y + h, 2, 2, '#16181c'); rect(ctx, x + w - 4, y + h, 2, 2, '#16181c'); // little feet
}

function door(ctx) {
  const x = DOOR_X, y = 6;
  rect(ctx, x - 3, y - 2, 34, 44, '#6b4f3a');
  rect(ctx, x, y, 28, 42, '#b98a5e');
  rect(ctx, x + 3, y + 3, 22, 14, '#a57650'); rect(ctx, x + 3, y + 21, 22, 18, '#a57650');
  rect(ctx, x + 8, y + 5, 12, 9, '#a9d8f5'); rect(ctx, x + 8, y + 5, 12, 1, '#d8f1ff');
  rect(ctx, x + 22, y + 22, 3, 3, '#f2c744'); px(ctx, x + 22, y + 22, '#fff1a8');
  // the black carpet runner: from the door all the way down to Xin's cubicle wall (it runs
  // under the processing table in front of it)
  const xd = deskById('xin');
  const end = xd.y - BACK_PANEL_DY - PANEL_UP - 2;
  rect(ctx, x - 2, 48, 32, end - 48, '#24262b');
  rect(ctx, x - 2, 48, 1, end - 48, '#33363d'); rect(ctx, x + 29, 48, 1, end - 48, '#1a1c20'); // its edges
  const r = rng(77);
  for (let k = 0; k < ((end - 48) * 32) / 14; k++) px(ctx, x - 1 + Math.floor(r() * 30), 48 + Math.floor(r() * (end - 48)), r() < 0.5 ? '#2f3238' : '#1c1e22');
}

// The workstation's computers: half Windows PCs, half Macs (just the look, no logos).
const WS_OS = {
  win: { body: C.mon, screen: '#2f7fd6', lines: '#9cc8f5', key: '#3a3f4b', keyD: '#59606e' }, // black monitor, blue desktop, black keyboard
  mac: { body: '#c9ccd1', screen: '#8fb0e8', lines: '#e8eefb', key: '#f2f3f5', keyD: '#d2d5da', chin: '#e6e8eb' }, // silver all-in-one, white keyboard
};
function wsColumn(ctx, x, seatsOnRight, isComputer, os = 'win') {
  // one long, open work surface with three computers on it (no dividers between them)
  const o = WS_OS[os];
  const top = WS_TOP, h = ROOM_H - 10 - 4 - WS_TOP; // runs all the way down to the bottom wall (its 4px front edge meets it)
  rect(ctx, x, top, WS_W, h, C.ws);
  rect(ctx, x, top, WS_W, 1, C.wsL);
  rect(ctx, seatsOnRight ? x : x + WS_W - 3, top, 3, h, C.wsD); // the back edge
  rect(ctx, x, top + h, WS_W, 4, C.wsD);
  WS_SEAT_Y.forEach((sy, i) => {
    const y = sy - 22;
    // the monitor seen side-on (its screen facing the seat), then the keyboard
    const mx = seatsOnRight ? x + 4 : x + WS_W - 9, sx = seatsOnRight ? x + 8 : x + WS_W - 11, kx = seatsOnRight ? x + 13 : x + 3;
    rect(ctx, mx, y - 2, 5, 16, o.body);
    if (o.chin) rect(ctx, mx, y + 11, 5, 3, o.chin); // the Mac's pale chin
    rect(ctx, sx, y - 1, 3, o.chin ? 11 : 13, o.screen);
    rect(ctx, sx + 1, y + 1, 1, 2, o.lines); rect(ctx, sx + 1, y + 5, 1, 4, o.lines);
    rect(ctx, kx, y + 2, 4, 12, o.key); for (let k = 0; k < 5; k++) px(ctx, kx + 1 + (k % 2), y + 4 + k * 2, o.keyD);
    if (i === 0 && isComputer) { // the shared computer: its tower under the first bay
      rect(ctx, x + 4, y + 18, 9, 12, '#3a3f4b'); px(ctx, x + 11, y + 20, '#7fe0b0'); rect(ctx, x + 5, y + 24, 6, 1, '#59606e');
    }
  });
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

/**
 * The wall clock up close (click it in the room): the same clock, in detail, on a size x size
 * canvas. A wooden rim with a highlight, a cream face, 60 minute ticks (longer every 5), the
 * numbers 1 to 12, a dark hour and minute hand, a thin red second hand that sweeps smoothly, and
 * a brass center cap. Redraw it often (it's smooth at 10 times a second).
 */
export function drawBigClock(ctx, size, date = new Date()) {
  const c = size / 2, R = size / 2 - 2;
  ctx.clearRect(0, 0, size, size);
  const circle = (r, fill) => { ctx.beginPath(); ctx.arc(c, c, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); };
  // the rim: wood, darker toward the edge, with a light catching its top left
  const wood = ctx.createRadialGradient(c - R * 0.3, c - R * 0.3, R * 0.2, c, c, R);
  wood.addColorStop(0, '#a37a5c'); wood.addColorStop(0.75, '#7a5a44'); wood.addColorStop(1, '#4e3829');
  circle(R, wood);
  circle(R * 0.9, '#5a4130'); // (the inner lip)
  // the face: cream, a touch darker at the edge
  const face = ctx.createRadialGradient(c, c, R * 0.1, c, c, R * 0.87);
  face.addColorStop(0, '#fffdf6'); face.addColorStop(1, '#f1ead8');
  circle(R * 0.87, face);
  // the ticks: every minute, a longer, thicker one every 5
  ctx.lineCap = 'round';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, big = i % 5 === 0;
    const r1 = R * 0.82, r0 = big ? R * 0.7 : R * 0.77;
    ctx.beginPath();
    ctx.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0);
    ctx.lineTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1);
    ctx.strokeStyle = big ? '#2c2230' : '#9aa4ad';
    ctx.lineWidth = big ? size * 0.014 : size * 0.006;
    ctx.stroke();
  }
  // the numbers
  ctx.fillStyle = '#2c2230';
  ctx.font = `800 ${Math.round(size * 0.085)}px Nunito, system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let n = 1; n <= 12; n++) {
    const a = (n / 12) * Math.PI * 2, r = R * 0.57;
    ctx.fillText(String(n), c + Math.sin(a) * r, c - Math.cos(a) * r + size * 0.004);
  }
  // the hands (with a soft shadow, as if they stand a little off the face)
  const h = date.getHours() % 12, m = date.getMinutes(), s = date.getSeconds() + date.getMilliseconds() / 1000;
  const hand = (frac, len, width, color, tail = 0) => {
    const a = frac * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(c - Math.sin(a) * tail, c + Math.cos(a) * tail);
    ctx.lineTo(c + Math.sin(a) * len, c - Math.cos(a) * len);
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  };
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = size * 0.015; ctx.shadowOffsetX = size * 0.008; ctx.shadowOffsetY = size * 0.01;
  hand((h + m / 60) / 12, R * 0.42, size * 0.035, '#2c2230', R * 0.08);
  hand((m + s / 60) / 60, R * 0.66, size * 0.024, '#2c2230', R * 0.1);
  hand(s / 60, R * 0.74, size * 0.009, '#e2574c', R * 0.18);
  ctx.restore();
  // the center cap: brass, with a red dot for the second hand
  circle(size * 0.03, '#c9a24a');
  circle(size * 0.014, '#e2574c');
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
 * The TV behind Ashley's desk: the weather, or during the team meeting a video call (or, when
 * the meeting is in another room, a sign: call = { sign: [line 1, line 2] }).
 * weather: { temp, unit, kind, isDay } or null while it hasn't loaded.
 * call: null, or { faces: [{ skin, hair, shirt }], speaker } for the people working from home
 *   (an empty list shows the room's own camera). The speaker's tile lights up with sound bars.
 */
export function drawTV(ctx, call, t, weather) {
  const w = 44, h = 22;
  ctx.clearRect(0, 0, w, h);
  rect(ctx, 0, 0, w, h, '#1d2129');
  if (call && call.sign) { // the meeting is somewhere else: a sign on the screen
    rect(ctx, 2, 2, w - 4, h - 5, '#24324a');
    const [a, b] = call.sign;
    tinyText(ctx, a, Math.floor((w - tinyWidth(a)) / 2), 4, '#ffffff');
    tinyText(ctx, b, Math.floor((w - tinyWidth(b)) / 2), 11, '#f2cf4a');
  } else if (call) {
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

/** A little speech bubble with "...", its tail at the bottom left (11 x 9). */
export function drawChatBubble(ctx) {
  rect(ctx, 1, 0, 9, 1, '#2b2131'); rect(ctx, 0, 1, 11, 5, '#2b2131'); rect(ctx, 1, 6, 9, 1, '#2b2131');
  rect(ctx, 1, 1, 9, 5, '#fffaf0');
  rect(ctx, 2, 7, 2, 1, '#2b2131'); px(ctx, 2, 8, '#2b2131');
  [3, 5, 7].forEach((x) => px(ctx, x, 3, '#2b2131'));
}

/** The food-break bowl on a white placemat (it floats over the eater's head). BOWL_W x BOWL_H. */
export const BOWL_W = 14, BOWL_H = 11;
export function drawBowl(ctx) {
  // the white placemat, with a dark outline and rounded corners
  rect(ctx, 1, 0, BOWL_W - 2, BOWL_H, '#2f3542'); rect(ctx, 0, 1, BOWL_W, BOWL_H - 2, '#2f3542');
  rect(ctx, 1, 1, BOWL_W - 2, BOWL_H - 2, '#ffffff');
  const o = 2; // the bowl, in the middle of it
  rect(ctx, o + 1, o + 2, 8, 1, '#f4efe4'); rect(ctx, o, o + 3, 10, 3, '#e2574c'); rect(ctx, o + 1, o + 6, 8, 1, '#b8302a');
  px(ctx, o + 3, o + 1, '#f2cf4a'); px(ctx, o + 5, o + 1, '#6dbb5c'); px(ctx, o + 6, o + 2, '#f2cf4a');
  rect(ctx, o + 8, o, 1, 3, '#8a5a34'); rect(ctx, o + 9, o, 1, 3, '#8a5a34');
}
