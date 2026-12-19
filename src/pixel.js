// Small helpers for drawing pixel art onto plain canvases.
// Everything in the game is drawn in code (no image files), so all of it is original.

export const INK = '#2b2131'; // outline colour used everywhere

/**
 * A fresh canvas. Canvases are drawn on, never read, so the browser can keep them on the
 * graphics card; to read pixels back, use readPixels (it reads from a copy set up for that).
 */
export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return c;
}

let readCanvas = null;
/** The RGBA pixels of a canvas (through one shared scratch canvas that's quick to read). */
export function readPixels(src) {
  const w = src.width, h = src.height;
  if (!readCanvas) readCanvas = document.createElement('canvas');
  if (readCanvas.width < w || readCanvas.height < h) { readCanvas.width = Math.max(readCanvas.width, w); readCanvas.height = Math.max(readCanvas.height, h); }
  const rctx = readCanvas.getContext('2d', { willReadFrequently: true });
  rctx.clearRect(0, 0, w, h);
  rctx.drawImage(src, 0, 0);
  return rctx.getImageData(0, 0, w, h).data;
}

export function rect(ctx, x, y, w, h, color) {
  if (!color || w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function px(ctx, x, y, color) {
  rect(ctx, x, y, 1, 1, color);
}

/** Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour. */
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1, 7), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

export function mix(a, b, t) {
  const A = parseInt(a.slice(1, 7), 16), B = parseInt(b.slice(1, 7), 16);
  const ch = (s) => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t);
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}

/** Deterministic random numbers so tufts of grass don't jump around on redraw. */
export function rng(seed) {
  let s = typeof seed === 'string' ? [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) : seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Size of a pack sprite ({ palette, rows }). */
export function spriteSize(s) {
  return { w: Math.max(...s.rows.map((r) => r.length)), h: s.rows.length };
}

/**
 * Draw a pack sprite onto a context. '.' or ' ' is transparent, every other
 * character is looked up in the palette.
 */
export function drawSprite(ctx, s, x, y, opts = {}) {
  const { w } = spriteSize(s);
  s.rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '.' || ch === ' ') continue;
      const col = s.palette[ch];
      if (!col) continue;
      const xx = opts.flip ? x + (w - 1 - i) : x + i;
      px(ctx, xx, y + j, opts.gray ? grayish(col) : col);
    }
  });
}

export function grayish(hex) {
  const n = parseInt(hex.slice(1, 7), 16);
  const v = Math.round((((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 3) * 0.75);
  return '#' + ((1 << 24) | (v << 16) | (v << 8) | v).toString(16).slice(1);
}

/** Return a new canvas, 1px bigger on every side, with a dark outline around the art. */
export function outlined(src, color = INK) {
  const w = src.width, h = src.height;
  const out = makeCanvas(w + 2, h + 2);
  const data = readPixels(src);
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] > 0;
  const octx = out.getContext('2d');
  octx.fillStyle = color;
  for (let y = -1; y <= h; y++) {
    for (let x = -1; x <= w; x++) {
      if (solid(x, y)) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) octx.fillRect(x + 1, y + 1, 1, 1);
    }
  }
  octx.drawImage(src, 1, 1);
  return out;
}

/** Render a pack sprite to its own canvas, outlined by default. */
export function spriteCanvas(s, { outline = true, gray = false } = {}) {
  const { w, h } = spriteSize(s);
  const c = makeCanvas(w, h);
  drawSprite(c.getContext('2d'), s, 0, 0, { gray });
  return outline ? outlined(c) : c;
}

// A tiny 3x5 pixel font: digits, capitals (small letters are drawn as capitals) and some
// punctuation. Used for signs like "439" and for writing on the whiteboard.
const FONT = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111',
  '4': '101101111001001', '5': '111100111001111', '6': '111100111101111', '7': '111001010010010',
  '8': '111101111101111', '9': '111101111001111', T: '111010010010010', C: '111100100100111',
  A: '010101111101101', B: '110101110101110', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', O: '111101101101111', U: '101101101101111', ' ': '000000000000000',
  '-': '000000111000000', G: '111100101101111', H: '101101111101101', I: '111010010010111',
  J: '001001001101111', K: '101101110101101', L: '100100100100111', M: '101111111101101',
  N: '110101101101101', P: '111101111100100', Q: '111101101111011', R: '110101110101101',
  S: '111100111001111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111', '!': '010010010000010', '?': '111001011000010',
  '.': '000000000000010', ',': '000000000010100', ':': '000010000010000', "'": '010010000000000',
  '+': '000010111010000', '=': '000111000111000', '/': '001001010100100', '(': '010100100100010',
  ')': '010001001001010', '#': '101111101111101', '&': '010101010101011', '%': '101001010100101',
  '<': '001010100010001', '>': '100010001010100', '"': '101101000000000', '*': '000101010101000',
  '@': '111101111100111', '$': '011110010011110', '_': '000000000000111',
};
/** The width in pixels of text in the tiny font (4 per letter, with the gap). */
export const tinyWidth = (text) => text.length * 4 - 1;
export function tinyText(ctx, text, x, y, color) {
  [...text].forEach((ch, k) => {
    const g = FONT[ch] || FONT[ch.toUpperCase()] || FONT[' '];
    for (let i = 0; i < 15; i++) if (g[i] === '1') px(ctx, x + k * 4 + (i % 3), y + Math.floor(i / 3), color);
  });
}
