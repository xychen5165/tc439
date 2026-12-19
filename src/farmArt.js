// Farm art, from the sketch:
//  - the farm space: a 3 x 2 grid of six lands (locked ones show a padlock)
//  - the close-up of one land: planting rows in the middle, a wooden strip across the top
//    kept clear for the toolbar (drawn in HTML on top).
import { rect, px, rng, shade } from './pixel.js';

export const FARM_W = 480;
export const FARM_H = 288;

export const HUB_TILES = [0, 1, 2, 3, 4, 5].map((i) => ({ x: 22 + (i % 3) * 148, y: 32 + Math.floor(i / 3) * 128, w: 136, h: 110 }));
/** The wooden strip across the top of a land, kept clear for the toolbar (drawn in HTML). */
export const TOOL_STRIP_H = 34;
export const PLOT_AREA = { x: 12, y: TOOL_STRIP_H + 8, w: 456, h: 288 - TOOL_STRIP_H - 16 };

const G = { grass: '#8fcf6a', grassD: '#7dbd5a', grassL: '#a6dd82', dirt: '#d9b98a', dirtD: '#c4a173' };

/** Bottom-centre anchor of each cell (where an item stands) for a layout, scaled to the rect z. */
export function cellAnchors(layout, z) {
  if (layout === 'plots') { // 6 planting rows running top to bottom, 3 spots in each
    const cols = 6, rows = 3, gx = (z.w - 12) / cols, gy = (z.h - 12) / rows;
    const out = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const w = Math.round(gx * 0.7), x = Math.round(z.x + 6 + c * gx + (gx - w) / 2);
      const y = Math.round(z.y + 6 + r * gy), h = Math.round(gy - 4);
      out.push({ x: x + Math.round(w / 2), y: y + h - Math.max(3, Math.round(h * 0.12)), tile: { x, y, w, h } });
    }
    return out;
  }
  const rel = {
    pond: [[0.2, 0.45], [0.45, 0.36], [0.7, 0.44], [0.3, 0.78], [0.56, 0.72], [0.8, 0.8]],
    pasture: [[0.36, 0.5], [0.6, 0.42], [0.85, 0.55], [0.3, 0.86], [0.55, 0.8], [0.82, 0.9]],
    cave: [[0.12, 0.62], [0.3, 0.76], [0.14, 0.94], [0.88, 0.62], [0.7, 0.76], [0.86, 0.94]],
    shop: [[0.2, 0.5], [0.5, 0.5], [0.8, 0.5], [0.2, 0.88], [0.5, 0.88], [0.8, 0.88]],
    lab: [[0.18, 0.52], [0.5, 0.46], [0.82, 0.52], [0.18, 0.9], [0.5, 0.86], [0.82, 0.9]],
  }[layout] || [];
  return rel.map(([a, b]) => ({ x: Math.round(z.x + a * z.w), y: Math.round(z.y + b * z.h) }));
}

function bush(ctx, x, y, berry) {
  rect(ctx, x - 6, y - 4, 12, 6, '#4f9a44'); rect(ctx, x - 4, y - 7, 8, 4, '#5fae4e'); px(ctx, x - 2, y - 6, '#8fd06e');
  if (berry) { px(ctx, x - 3, y - 2, berry); px(ctx, x + 2, y - 4, berry); px(ctx, x + 3, y, berry); }
}

function fenceH(ctx, x, y, w) {
  rect(ctx, x, y + 2, w, 2, '#e8e0d0'); rect(ctx, x, y + 6, w, 2, '#e8e0d0');
  for (let i = x; i < x + w; i += 6) { rect(ctx, i, y - 1, 3, 11, '#f7f2e8'); px(ctx, i + 1, y - 2, '#f7f2e8'); rect(ctx, i + 2, y, 1, 10, '#d0c6b2'); }
}
function fenceV(ctx, x, y, h) {
  for (let j = y; j < y + h; j += 6) { rect(ctx, x, j, 3, 4, '#f7f2e8'); rect(ctx, x + 2, j, 1, 4, '#d0c6b2'); }
  rect(ctx, x + 1, y, 1, h, '#e8e0d0');
}
function woodFence(ctx, z) {
  const c = '#a8774e', d = '#7d5535';
  rect(ctx, z.x, z.y, z.w, 2, c); rect(ctx, z.x, z.y + z.h - 2, z.w, 2, c);
  rect(ctx, z.x, z.y, 2, z.h, c); rect(ctx, z.x + z.w - 2, z.y, 2, z.h, c);
  for (let i = z.x; i <= z.x + z.w - 3; i += 16) { rect(ctx, i, z.y - 2, 3, 6, d); rect(ctx, i, z.y + z.h - 4, 3, 6, d); }
  for (let j = z.y; j <= z.y + z.h - 3; j += 16) { rect(ctx, z.x - 1, j, 4, 4, d); rect(ctx, z.x + z.w - 3, j, 4, 4, d); }
}

function grass(ctx, x, y, w, h, seed) {
  rect(ctx, x, y, w, h, G.grass);
  const r = rng(seed);
  for (let k = 0; k < (w * h) / 260; k++) {
    const xx = x + Math.floor(r() * w), yy = y + Math.floor(r() * h);
    const c = r() < 0.6 ? G.grassD : G.grassL;
    px(ctx, xx, yy, c); px(ctx, xx + 1, yy - 1, c);
  }
  for (let k = 0; k < (w * h) / 3500; k++) px(ctx, x + Math.floor(r() * w), y + Math.floor(r() * h), ['#f4efe4', '#f2cf4a', '#ec8fb8'][k % 3]);
}

// ---------------------------------------------------------------- one land, scaled to a rect
/** Speckle a rect with a few colours (clods, grit, straw...). */
function speckle(ctx, x, y, w, h, colors, density, seed) {
  const r = rng(seed);
  for (let k = 0; k < Math.round(w * h * density); k++) {
    const c = colors[Math.floor(r() * colors.length)];
    const xx = x + Math.floor(r() * w), yy = y + Math.floor(r() * h);
    px(ctx, xx, yy, c);
    if (r() < 0.35) px(ctx, xx + 1, yy, c); // some clods are 2 px wide
  }
}

/** One raised bed of tilled soil: mounded furrows, clods and pebbles, a dark damp edge. */
function soilBed(ctx, x, y, w, h, seed) {
  rect(ctx, x - 1, y + 1, w + 2, h + 1, '#4a2e1a'); // the bed's shadow on the path
  rect(ctx, x, y, w, h, '#6e4529');
  // furrows: a lit ridge, the soil, then a shadowed trough, over and over
  for (let j = y + 2; j < y + h - 3; j += 6) {
    rect(ctx, x + 1, j, w - 2, 1, '#8a5c3a');
    rect(ctx, x + 1, j + 1, w - 2, 1, '#7a4f31');
    rect(ctx, x + 1, j + 4, w - 2, 1, '#5a3820');
  }
  speckle(ctx, x + 1, y + 1, w - 2, h - 3, ['#8f6342', '#5a3820', '#4f311c', '#9a8672', '#7d5233'], 0.05, seed);
  rect(ctx, x, y, w, 1, '#94663f'); // sunlit top edge
  rect(ctx, x, y, 1, h, '#7d5233'); rect(ctx, x + w - 1, y, 1, h, '#55361f'); // rounded sides
  rect(ctx, x, y + h - 2, w, 2, '#4f321d'); // damp front edge
}

function plotsLand(ctx, z) {
  // packed-dirt paths with bits of straw between the beds
  rect(ctx, z.x, z.y, z.w, z.h, '#c29a68');
  speckle(ctx, z.x, z.y, z.w, z.h, ['#b08654', '#d2ad7a', '#a77e4f', '#e2c48a'], 0.03, 'path' + z.x + z.y);
  const sr = rng('straw' + z.x);
  for (let k = 0; k < Math.round(z.w * z.h / 900); k++) rect(ctx, z.x + Math.floor(sr() * z.w), z.y + Math.floor(sr() * z.h), 3, 1, '#e8cf8a');
  rect(ctx, z.x, z.y, z.w, 2, '#d4ae7b');
  const cells = cellAnchors('plots', z);
  for (let c = 0; c < 6; c++) { // one long raised bed per row, like the sketch
    const t0 = cells[c].tile, t2 = cells[12 + c].tile;
    soilBed(ctx, t0.x, t0.y, t0.w, t2.y + t2.h - t0.y, 'bed' + c + z.x);
  }
  cells.forEach((a) => { rect(ctx, a.x - 2, a.y - 2, 5, 2, '#3f2716'); px(ctx, a.x - 2, a.y - 3, '#8a5c3a'); px(ctx, a.x + 2, a.y - 3, '#8a5c3a'); }); // planting holes
}

function pondLand(ctx, z) {
  grass(ctx, z.x, z.y, z.w, z.h, 'pg' + z.x + z.y);
  const cx = z.x + z.w / 2, cy = z.y + z.h / 2 + 2, rx = z.w / 2 - 6, ry = z.h / 2 - 4;
  for (let dy = -ry - 3; dy <= ry + 3; dy++) {
    const f = 1 - (dy / (ry + 3)) ** 2; if (f < 0) continue;
    const w = Math.round(Math.sqrt(f) * (rx + 4));
    rect(ctx, cx - w, cy + dy, w * 2, 1, '#e6d29a');
  }
  for (let dy = -ry; dy <= ry; dy++) {
    const f = 1 - (dy / ry) ** 2; if (f < 0) continue;
    const w = Math.round(Math.sqrt(f) * rx);
    rect(ctx, cx - w, cy + dy, w * 2, 1, dy < -ry / 2 ? '#7ecbe6' : dy < ry / 3 ? '#5fb7d9' : '#4aa2c8');
  }
  const r = rng('pond' + z.x + z.y);
  for (let k = 0; k < Math.round(z.w / 14); k++) rect(ctx, cx - rx + 12 + Math.floor(r() * Math.max(1, rx * 2 - 24)), cy - ry + 6 + Math.floor(r() * Math.max(1, ry * 2 - 10)), 3 + Math.floor(r() * 4), 1, '#a8e0f5');
  [[0.12, 0.3], [0.85, 0.35], [0.2, 0.82]].forEach(([a, b]) => {
    const lx = z.x + a * z.w, ly = z.y + b * z.h;
    rect(ctx, lx - 3, ly - 2, 7, 4, '#5fae4e'); px(ctx, lx, ly - 2, '#4aa2c8'); px(ctx, lx + 1, ly - 3, '#ec8fb8');
  });
  [[z.x + 8, z.y + 12], [z.x + z.w - 12, z.y + z.h - 14]].forEach(([x, y]) => { for (let i = 0; i < 4; i++) { rect(ctx, x + i * 2, y - 6 + (i % 2) * 2, 1, 8, '#4f9a44'); rect(ctx, x + i * 2, y - 8 + (i % 2) * 2, 1, 3, '#8a5a34'); } });
  rect(ctx, z.x + z.w - 40, z.y + 4, 16, 18, '#b5845a'); // the little dock
  for (let j = z.y + 4; j < z.y + 22; j += 3) rect(ctx, z.x + z.w - 40, j, 16, 1, '#9b6a45');
}

function pastureLand(ctx, z) {
  rect(ctx, z.x, z.y, z.w, z.h, '#9ad672');
  const r = rng('past' + z.x + z.y);
  for (let k = 0; k < (z.w * z.h) / 350; k++) { const x = z.x + 4 + Math.floor(r() * (z.w - 8)), y = z.y + 4 + Math.floor(r() * (z.h - 8)); px(ctx, x, y, '#7dbd5a'); px(ctx, x + 1, y - 1, '#7dbd5a'); }
  // little red barn in the corner
  const bx = z.x + 6, by = z.y + 6;
  rect(ctx, bx, by + 10, 34, 24, '#c0453a'); for (let i = 0; i < 34; i += 4) rect(ctx, bx + i, by + 10, 1, 24, '#a33a30');
  for (let r2 = 0; r2 < 10; r2++) rect(ctx, bx + 8 - r2 * 0.8, by + r2, 18 + r2 * 1.6, 1, '#6b4f3a');
  rect(ctx, bx + 11, by + 18, 12, 16, '#f4efe4'); rect(ctx, bx + 12, by + 19, 10, 15, '#8a3a30');
  rect(ctx, bx + 12, by + 19, 10, 1, '#f4efe4'); rect(ctx, bx + 16, by + 19, 1, 15, '#f4efe4');
  // trough and hay
  const tx = z.x + z.w - 40, ty = z.y + 10;
  rect(ctx, tx, ty, 26, 8, '#9b6a45'); rect(ctx, tx + 2, ty + 1, 22, 4, '#5fb7d9'); rect(ctx, tx, ty + 8, 26, 2, '#7d5535');
  rect(ctx, z.x + 46, z.y + 8, 14, 10, '#e8c86a'); rect(ctx, z.x + 46, z.y + 12, 14, 1, '#9b6a45'); rect(ctx, z.x + 46, z.y + 17, 14, 1, '#c9a443');
  woodFence(ctx, z);
}

function caveLand(ctx, z) {
  rect(ctx, z.x, z.y, z.w, z.h, '#b7aa98');
  const r = rng('cave' + z.x + z.y);
  const cliff = Math.min(34, Math.round(z.h * 0.3));
  for (let k = 0; k < (z.w * z.h) / 160; k++) px(ctx, z.x + Math.floor(r() * z.w), z.y + cliff + Math.floor(r() * (z.h - cliff)), r() < 0.5 ? '#a1937f' : '#cbbfad');
  for (let j = 0; j < cliff; j++) {
    const wob = Math.round(Math.sin(j * 0.7) * 2);
    rect(ctx, z.x - wob, z.y + j, z.w + wob * 2, 1, j < 4 ? '#6dbb5c' : j < 6 ? '#4f9a44' : j % 7 === 0 ? '#6f665e' : '#857a70');
  }
  const mx = z.x + z.w / 2, mh = Math.round(cliff * 0.7);
  for (let j = 0; j < mh; j++) { const w = Math.round(Math.sqrt(Math.max(0, 1 - ((mh - j) / mh) ** 2)) * 16); rect(ctx, mx - w, z.y + cliff - mh + j, w * 2, 1, '#2a2329'); }
  rect(ctx, mx - 18, z.y + cliff - mh, 3, mh + 2, '#8a5a34'); rect(ctx, mx + 15, z.y + cliff - mh, 3, mh + 2, '#8a5a34'); rect(ctx, mx - 20, z.y + cliff - mh - 2, 40, 4, '#9b6a45');
  rect(ctx, mx + 20, z.y + cliff - mh + 4, 3, 4, '#f2cf4a'); px(ctx, mx + 21, z.y + cliff - mh + 3, '#fff3b0');
  for (let j = z.y + cliff; j < z.y + z.h; j += 4) rect(ctx, mx - 7, j, 14, 2, '#7a5236');
  rect(ctx, mx - 6, z.y + cliff, 1, z.h - cliff, '#8c939c'); rect(ctx, mx + 5, z.y + cliff, 1, z.h - cliff, '#8c939c');
  const cy2 = z.y + z.h - 22;
  rect(ctx, mx - 9, cy2, 18, 10, '#6f6f7d'); rect(ctx, mx - 9, cy2, 18, 2, '#9a9aa6'); rect(ctx, mx - 7, cy2 - 3, 14, 4, '#e0874a'); px(ctx, mx - 3, cy2 - 4, '#a77be0'); px(ctx, mx + 3, cy2 - 4, '#c9c3b6');
  rect(ctx, mx - 8, cy2 + 10, 4, 3, '#2a2329'); rect(ctx, mx + 4, cy2 + 10, 4, 3, '#2a2329');
}

function shopLand(ctx, z) { // a little cafe: checkered floor, back wall with shelves, two counters
  for (let j = 0; j < z.h; j += 8) for (let i = 0; i < z.w; i += 8) rect(ctx, z.x + i, z.y + j, Math.min(8, z.w - i), Math.min(8, z.h - j), ((i + j) / 8) % 2 ? '#f1e6d2' : '#d9c7a8');
  const wallH = Math.max(14, Math.round(z.h * 0.24));
  rect(ctx, z.x, z.y, z.w, wallH, '#7d5535');
  for (let i = 0; i < z.w; i += 12) { rect(ctx, z.x + i, z.y, 6, 5, '#e2574c'); rect(ctx, z.x + i + 6, z.y, 6, 5, '#f4efe4'); } // awning
  const sy = z.y + Math.round(wallH * 0.65);
  rect(ctx, z.x + 4, sy, z.w - 8, 2, '#c39167');
  const r = rng('shop' + z.x + z.y);
  for (let i = z.x + 8; i < z.x + z.w - 8; i += 7) { const c = ['#f4efe4', '#c49a64', '#6dbb5c', '#e2574c'][Math.floor(r() * 4)]; rect(ctx, i, sy - 4, 4, 4, c); }
  const a = cellAnchors('shop', z);
  [a[0].y, a[3].y].forEach((ay) => {
    rect(ctx, z.x + 6, ay - 5, z.w - 12, 7, '#b5845a'); rect(ctx, z.x + 6, ay - 5, z.w - 12, 1, '#d1a273');
    rect(ctx, z.x + 6, ay + 2, z.w - 12, 5, '#8a5a34');
  });
}

function labLand(ctx, z) { // metal floor, consoles on the back wall, glowing pads
  rect(ctx, z.x, z.y, z.w, z.h, '#3a4252');
  for (let i = 0; i < z.w; i += 12) rect(ctx, z.x + i, z.y, 1, z.h, '#465064');
  for (let j = 0; j < z.h; j += 12) rect(ctx, z.x, z.y + j, z.w, 1, '#465064');
  const wallH = Math.max(14, Math.round(z.h * 0.22));
  rect(ctx, z.x, z.y, z.w, wallH, '#2a3040');
  const r = rng('lab' + z.x + z.y);
  for (let i = z.x + 6; i < z.x + z.w - 14; i += 20) {
    rect(ctx, i, z.y + 3, 14, wallH - 6, '#1a2030');
    for (let k = 0; k < 3; k++) rect(ctx, i + 2, z.y + 5 + k * 3, 3 + Math.floor(r() * 8), 1, ['#7fe0b0', '#8fd8ff', '#c58cf2'][k]);
  }
  cellAnchors('lab', z).forEach((p) => {
    for (let dy = -3; dy <= 3; dy++) { const w = Math.round(Math.sqrt(Math.max(0, 1 - (dy / 3.5) ** 2)) * 11); rect(ctx, p.x - w, p.y - 2 + dy, w * 2, 1, Math.abs(dy) === 3 ? '#7fe0b0' : '#5a6b8a'); }
  });
  // a little satellite dish in the corner
  const dx = z.x + z.w - 16, dy0 = z.y + z.h - 14;
  rect(ctx, dx, dy0, 10, 3, '#c0c6ce'); rect(ctx, dx + 2, dy0 - 3, 6, 3, '#c0c6ce'); rect(ctx, dx + 4, dy0 + 3, 2, 6, '#8c939c'); px(ctx, dx + 5, dy0 - 5, '#e2574c');
}

function wildLand(ctx, z) { // an unlocked wildcard land waiting for a pack
  grass(ctx, z.x, z.y, z.w, z.h, 'wild' + z.x + z.y);
  const sx = z.x + z.w / 2, sy = z.y + z.h / 2;
  rect(ctx, sx - 1, sy - 2, 3, 18, '#7a5236');
  rect(ctx, sx - 16, sy - 12, 32, 14, '#b5845a'); rect(ctx, sx - 16, sy - 12, 32, 1, '#d1a273'); rect(ctx, sx - 16, sy + 1, 32, 1, '#7a5236');
  rect(ctx, sx - 1, sy - 9, 3, 9, '#f4efe4'); rect(ctx, sx - 4, sy - 6, 9, 3, '#f4efe4'); // a "+" sign
}

function lockedLand(ctx, z) { // overgrown, with a padlock
  grass(ctx, z.x, z.y, z.w, z.h, 'lock' + z.x + z.y);
  const r = rng('lockb' + z.x + z.y);
  for (let k = 0; k < Math.round((z.w * z.h) / 900); k++) bush(ctx, z.x + 10 + Math.floor(r() * (z.w - 20)), z.y + 12 + Math.floor(r() * (z.h - 18)), null);
}

export function drawPadlock(ctx, cx, cy) {
  rect(ctx, cx - 6, cy - 12, 12, 2, '#9aa4ad'); rect(ctx, cx - 6, cy - 12, 2, 8, '#9aa4ad'); rect(ctx, cx + 4, cy - 12, 2, 8, '#9aa4ad');
  rect(ctx, cx - 4, cy - 10, 8, 1, '#6f7787');
  rect(ctx, cx - 9, cy - 4, 18, 14, '#f2c744'); rect(ctx, cx - 9, cy - 4, 18, 2, '#ffe08a'); rect(ctx, cx - 9, cy + 8, 18, 2, '#c9a443');
  rect(ctx, cx - 1, cy, 3, 3, '#2b2131'); rect(ctx, cx, cy + 3, 1, 3, '#2b2131');
}

export function drawLand(ctx, layout, z) {
  if (layout === 'plots') plotsLand(ctx, z);
  else if (layout === 'pond') pondLand(ctx, z);
  else if (layout === 'pasture') pastureLand(ctx, z);
  else if (layout === 'cave') caveLand(ctx, z);
  else if (layout === 'shop') shopLand(ctx, z);
  else if (layout === 'lab') labLand(ctx, z);
  else wildLand(ctx, z);
}

/**
 * The farm space. lands: six { layout, locked } entries; a locked land with a layout
 * shows a dimmed preview of what's behind the padlock.
 */
export function drawHub(ctx, lands) {
  grass(ctx, 0, 0, FARM_W, FARM_H, 'hub');
  // dirt paths between the lands
  rect(ctx, 10, 148, FARM_W - 20, 8, G.dirt);
  [162, 310].forEach((x) => rect(ctx, x, 22, 8, FARM_H - 34, G.dirt));
  const r = rng('paths');
  for (let k = 0; k < 120; k++) px(ctx, 10 + Math.floor(r() * (FARM_W - 20)), 148 + Math.floor(r() * 8), G.dirtD);
  fenceH(ctx, 8, 16, FARM_W - 16); fenceH(ctx, 8, FARM_H - 10, FARM_W - 16);
  fenceV(ctx, 8, 16, FARM_H - 24); fenceV(ctx, FARM_W - 11, 16, FARM_H - 24);

  lands.forEach((L, i) => {
    const t = HUB_TILES[i];
    rect(ctx, t.x - 4, t.y - 4, t.w + 8, t.h + 8, '#7d5535'); rect(ctx, t.x - 2, t.y - 2, t.w + 4, t.h + 4, '#a8774e');
    ctx.save();
    ctx.beginPath(); ctx.rect(t.x, t.y, t.w, t.h); ctx.clip();
    if (L.locked) {
      if (L.layout) drawLand(ctx, L.layout, t); else lockedLand(ctx, t);
      ctx.globalAlpha = 0.55; rect(ctx, t.x, t.y, t.w, t.h, '#2b2131'); ctx.globalAlpha = 1;
      drawPadlock(ctx, t.x + t.w / 2, t.y + t.h / 2 - 4);
    } else drawLand(ctx, L.layout, t);
    ctx.restore();
  });
}

/** The close-up of one land, with the wooden strip across the top for the toolbar. */
export function drawPlotBG(ctx, layout) {
  grass(ctx, 0, 0, FARM_W, FARM_H, 'plot');
  rect(ctx, 0, 0, FARM_W, TOOL_STRIP_H, '#a8774e');
  for (let i = 0; i < FARM_W; i += 24) rect(ctx, i, 0, 1, TOOL_STRIP_H, '#93663f'); // planks
  rect(ctx, 0, TOOL_STRIP_H - 3, FARM_W, 3, '#7d5535');
  const z = PLOT_AREA;
  rect(ctx, z.x - 4, z.y - 4, z.w + 8, z.h + 8, '#7d5535');
  drawLand(ctx, layout, z);
}

/** Tall grass tufts drawn over a pasture when it needs mowing. */
export function drawOvergrown(ctx, z) {
  const r = rng('grow' + z.x);
  for (let k = 0; k < Math.round((z.w * z.h) / 450); k++) {
    const x = z.x + 6 + Math.floor(r() * (z.w - 12)), y = z.y + 40 + Math.floor(r() * (z.h - 44));
    rect(ctx, x, y - 4, 1, 5, '#5fae4e'); rect(ctx, x + 2, y - 5, 1, 6, '#4f9a44'); rect(ctx, x + 1, y - 3, 1, 4, shade('#5fae4e', 0.2));
  }
}
