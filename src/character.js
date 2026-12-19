// Wardrobe-style pixel characters. A "look" is a small JSON object of choices;
// the art is painted from it in code, on a 16x24 grid, then outlined to 18x26.
import { makeCanvas, outlined, shade, mix } from './pixel.js';

export const CHAR_W = 18;
export const CHAR_H = 26;

export const OPTIONS = {
  skin: ['#ffe3cc', '#f6caa4', '#e2a97f', '#c98a5f', '#9c6440', '#6b4129'],
  hairColor: ['#2c2230', '#5a3a2a', '#8c5a34', '#d7a052', '#f2d98c', '#c4553d', '#e7e3dc', '#7c8be0', '#ec8fb8', '#5fa37c'],
  eyeColor: ['#2c2230', '#5a3a2a', '#3b6ea8', '#3f8a5a', '#8b5bb8'],
  clothColor: ['#e2574c', '#f29c38', '#f2cf4a', '#6dbb5c', '#3fa7a0', '#4f86d9', '#7a62c9', '#e581b4', '#f4efe4', '#59606e', '#2f3a52', '#9b6a45'],
  // hair is picked in three steps: length, then curls (not for bald), then a style (shoulder and long only)
  hairLen: [{ id: 'bald', name: 'Bald' }, { id: 'short', name: 'Short' }, { id: 'shoulder', name: 'Shoulder' }, { id: 'long', name: 'Long' }],
  hairCurl: [{ id: 'straight', name: 'Straight' }, { id: 'wavy', name: 'Wavy' }, { id: 'curly', name: 'Curly' }],
  hairStyle: [
    { id: 'down', name: 'Down' }, { id: 'lowpony', name: 'Low ponytail' }, { id: 'highpony', name: 'High ponytail' },
    { id: 'halfup', name: 'Half up' }, { id: 'bun', name: 'Bun' },
  ],
  eyes: [
    { id: 'big', name: 'Big' }, { id: 'dot', name: 'Dot' }, { id: 'sleepy', name: 'Sleepy' }, { id: 'lashes', name: 'Lashes' },
    { id: 'happy', name: 'Happy' }, { id: 'wide', name: 'Wide' }, { id: 'wink', name: 'Wink' },
  ],
  outfit: [
    { id: 'tee', name: 'T-shirt' }, { id: 'hoodie', name: 'Hoodie' }, { id: 'cardigan', name: 'Cardigan' },
    { id: 'shirt', name: 'Button-up' }, { id: 'polo', name: 'TC polo' }, { id: 'overalls', name: 'Overalls' },
  ],
  bottom: [
    { id: 'pants', name: 'Straight pants' }, { id: 'wide', name: 'Wide-leg pants' }, { id: 'joggers', name: 'Joggers' },
    { id: 'cargo', name: 'Cargo pants' }, { id: 'capris', name: 'Capris' }, { id: 'shorts', name: 'Shorts' },
    { id: 'skirt', name: 'Skirt' }, { id: 'longskirt', name: 'Long skirt' },
  ],
  shoes: [
    { id: 'sneakers', name: 'Sneakers' }, { id: 'loafers', name: 'Loafers' }, { id: 'boots', name: 'Boots' },
    { id: 'flats', name: 'Flats' }, { id: 'heels', name: 'Heels' }, { id: 'sandals', name: 'Sandals' },
  ],
  shoeColor: ['#4a3b3f', '#f4efe4', '#9b6a45', '#e2574c', '#4f86d9', '#6dbb5c', '#f2cf4a', '#e581b4'],
  dress: [{ id: 'none', name: 'No dress' }, { id: 'sundress', name: 'Sundress' }, { id: 'long', name: 'Long dress' }, { id: 'pinafore', name: 'Pinafore' }],
  hat: [
    { id: 'none', name: 'None' }, { id: 'beanie', name: 'Beanie' }, { id: 'cap', name: 'Cap' },
    { id: 'bucket', name: 'Bucket hat' }, { id: 'beret', name: 'Beret' }, { id: 'headphones', name: 'Headphones' },
    { id: 'flower', name: 'Flower clip' }, { id: 'catears', name: 'Cat ears' }, { id: 'crown', name: 'Crown' },
  ],
  glassesColor: ['#2c2230', '#59606e', '#9b6a45', '#c4553d', '#e581b4', '#4f86d9', '#3fa7a0', '#f2c744'],
  glasses: [
    { id: 'none', name: 'None' }, { id: 'round', name: 'Round' }, { id: 'square', name: 'Square' }, { id: 'shades', name: 'Shades' },
  ],
  acc: [
    { id: 'none', name: 'None' }, { id: 'lanyard', name: 'Badge' }, { id: 'tie', name: 'Tie' },
    { id: 'scarf', name: 'Scarf' }, { id: 'backpack', name: 'Backpack' },
  ],
};

/** Curls and styles only apply to some lengths. */
export const hasCurl = (look) => look.hairLen !== 'bald';
export const hasStyle = (look) => look.hairLen === 'shoulder' || look.hairLen === 'long';

export function defaultLook() {
  return {
    skin: OPTIONS.skin[1], hairLen: 'shoulder', hairCurl: 'straight', hairStyle: 'down', hairColor: OPTIONS.hairColor[1],
    eyes: 'big', eyeColor: OPTIONS.eyeColor[0],
    outfit: 'hoodie', outfitColor: OPTIONS.clothColor[5], pantsColor: OPTIONS.clothColor[10],
    hat: 'none', hatColor: OPTIONS.clothColor[0], glasses: 'none', glassesColor: '#c4553d', acc: 'lanyard', accColor: OPTIONS.clothColor[0],
    bottom: 'pants', shoes: 'sneakers', shoeColor: OPTIONS.shoeColor[0], dress: 'none', dressColor: OPTIONS.clothColor[7],
    blush: true, pencil: {},
  };
}

// Hair from the first versions (one "hair" choice) maps onto length / curls / style.
const OLD_HAIR = {
  short: ['short', 'straight', 'down'], bob: ['shoulder', 'straight', 'down'], long: ['long', 'straight', 'down'],
  ponytail: ['shoulder', 'straight', 'highpony'], buns: ['shoulder', 'straight', 'bun'], spiky: ['short', 'wavy', 'down'],
  curly: ['shoulder', 'curly', 'down'], buzz: ['short', 'straight', 'down'],
};

/** Fill in fields that older saves don't have. The old "Dress" top becomes a sundress. */
export function normalizeLook(look) {
  const l = { bottom: 'pants', shoes: 'sneakers', shoeColor: '#4a3b3f', dress: 'none', dressColor: look.outfitColor || '#e581b4', ...look };
  if (l.outfit === 'dress') { l.outfit = 'tee'; l.dress = 'sundress'; l.dressColor = look.outfitColor; }
  if (!l.hairLen) {
    const [len, curl, style] = OLD_HAIR[l.hair] || OLD_HAIR.bob;
    Object.assign(l, { hairLen: len, hairCurl: curl, hairStyle: style });
  }
  delete l.hair;
  l.hairCurl = l.hairCurl || 'straight';
  l.hairStyle = l.hairStyle || 'down';
  return l;
}

export function randomLook(rand = Math.random) {
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const id = (a) => pick(a).id;
  return {
    skin: pick(OPTIONS.skin), hairLen: rand() < 0.08 ? 'bald' : id(OPTIONS.hairLen.slice(1)), hairCurl: id(OPTIONS.hairCurl),
    hairStyle: rand() < 0.5 ? 'down' : id(OPTIONS.hairStyle), hairColor: pick(OPTIONS.hairColor), eyes: id(OPTIONS.eyes),
    eyeColor: pick(OPTIONS.eyeColor), outfit: id(OPTIONS.outfit), outfitColor: pick(OPTIONS.clothColor),
    pantsColor: pick(OPTIONS.clothColor), hat: rand() < 0.45 ? id(OPTIONS.hat) : 'none', hatColor: pick(OPTIONS.clothColor),
    glasses: rand() < 0.4 ? id(OPTIONS.glasses) : 'none', glassesColor: pick(['#2c2230', '#c4553d', '#4f86d9', '#9b6a45', '#7a62c9']), acc: rand() < 0.5 ? id(OPTIONS.acc) : 'none',
    accColor: pick(OPTIONS.clothColor), blush: rand() < 0.6, pencil: {},
    bottom: id(OPTIONS.bottom), shoes: id(OPTIONS.shoes), shoeColor: pick(OPTIONS.shoeColor),
    dress: rand() < 0.25 ? pick(OPTIONS.dress.slice(1)).id : 'none', dressColor: pick(OPTIONS.clothColor),
  };
}

// ---------------------------------------------------------------------------
// Painting. view: 'front' | 'back' | 'side' (side faces left).
// arms: 'down' | 'type' | 'eat'. frame: 0 or 1 for little animations.

function grid() {
  const g = new Array(16 * 24).fill(null);
  const ok = (x, y) => x >= 0 && x < 16 && y >= 0 && y < 24;
  const set = (x, y, c) => { if (c && ok(x, y)) g[y * 16 + x] = c; };
  const clear = (x, y) => { if (ok(x, y)) g[y * 16 + x] = null; };
  const r = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c); };
  return { g, set, clear, r };
}

/**
 * Hair, in two layers: behind() is painted before the body (hair hanging behind the
 * shoulders in the front view), front() after the face.
 */
function hairPainter(look, view, { set, clear, r }, skin, skinD) {
  const len = look.hairLen;
  const curl = look.hairCurl;
  const style = hasStyle(look) ? look.hairStyle : 'down';
  const hc = look.hairColor, hd = shade(hc, -0.28), hl = shade(hc, 0.22);
  const tie = '#e2574c';
  const wavy = curl === 'wavy', curly = curl === 'curly';
  const loose = len === 'shoulder' || len === 'long' ? style === 'down' || style === 'halfup' : false;
  const end = len === 'long' ? 15 : 11; // the last row loose hair reaches
  const tail = len === 'long' ? 7 : 4; // ponytail length
  // a hanging lock of hair, 1 to 2 pixels wide, that wiggles outward when wavy or curly (dir: -1 left, +1 right)
  const lock = (x, y0, y1, dir, col, width = 1) => {
    for (let y = y0; y <= y1; y++) {
      const off = wavy ? ((y >> 1) % 2 ? dir : 0) : curly ? (y % 2 ? dir : 0) : 0;
      for (let k = 0; k < width + (curly ? 1 : 0); k++) set(x + off - dir * k, y, col);
    }
  };
  const bald = len === 'bald';

  const behind = () => {
    if (bald || view !== 'front') return;
    if (loose) { lock(2, 5, end, -1, hd, 2); lock(13, 5, end, 1, hd, 2); }
    if (style === 'highpony') { r(13, 1, 2, 2, hc); lock(14, 3, 3 + tail, 1, hd); }
    if (style === 'lowpony') { set(13, 9, hd); set(13, 10, hd); if (len === 'long') set(13, 11, hd); }
  };

  const capFront = () => {
    if (curly) {
      r(4, 0, 8, 1, hc); r(3, 1, 10, 1, hc); r(2, 2, 12, 2, hc);
      [2, 4, 6, 9, 11, 13].forEach((x) => set(x, 4, hc));
      set(5, 1, hl); set(6, 1, hl); set(9, 2, hl); set(4, 3, hd); set(10, 3, hd); set(7, 2, hd);
      return;
    }
    r(4, 1, 8, 1, hc); r(3, 2, 10, 2, hc); set(4, 1, hl); set(5, 2, hl); set(6, 2, hl);
    if (wavy) { [3, 4, 5, 6, 9, 10, 11, 12].forEach((x) => set(x, 4, hc)); set(4, 5, hc); set(11, 5, hc); set(6, 4, hd); set(10, 4, hd); }
    else { r(3, 4, 4, 1, hc); r(9, 4, 4, 1, hc); }
  };

  const front = () => {
    if (bald) {
      if (view === 'front') set(5, 3, shade(skin, 0.3));
      if (view === 'side') { set(9, 6, skinD); set(9, 7, skinD); }
      return;
    }
    if (view === 'front') {
      capFront();
      if (loose) { // curtains that frame the face
        lock(2, 3, 10, -1, hc); lock(13, 3, 10, 1, hc);
        set(3, 5, hc); set(12, 5, hc); set(3, 6, hd); set(12, 6, hd); set(3, 7, hd); set(12, 7, hd);
        set(2, 10, hd); set(13, 10, hd);
      } else {
        set(3, 5, hc); set(12, 5, hc); set(3, 6, hd); set(12, 6, hd);
        if (len === 'short' && curly) { r(2, 4, 1, 3, hc); r(13, 4, 1, 3, hc); }
        if (len === 'short' && wavy) { set(2, 5, hc); set(13, 5, hc); }
      }
      if (style === 'bun') { r(5, 0, 6, 1, hd); r(6, 0, 4, 1, hc); set(7, 0, hl); }
      if (style === 'highpony') set(12, 1, tie);
    } else if (view === 'back') {
      // the back of the head
      if (curly) { r(3, 0, 10, 1, hc); r(2, 1, 12, 9, hc); clear(2, 1); clear(13, 1); }
      else { r(4, 1, 8, 1, hc); r(3, 2, 10, 8, hc); }
      r(4, 10, 8, 1, hc);
      set(5, 2, hl); set(6, 2, hl); r(3, 8, 10, 2, hd);
      if (len === 'short') {
        if (curly) [3, 6, 9, 12].forEach((x) => set(x, 10, hc));
        if (wavy) { set(3, 10, hd); set(12, 10, hd); }
      }
      if (loose) {
        if (curly) { r(1, 3, 14, end - 2, hc); for (let x = 1; x < 15; x += 2) set(x, end + 1, hc); for (let y = 4; y < end; y += 3) { set(4, y, hl); set(10, y + 1, hl); } }
        else r(2, 3, 12, end - 2, hc);
        r(2, end - 1, 12, 2, hd);
        if (wavy) { for (let x = 2; x < 14; x += 2) set(x, end + 1, hd); clear(2, end - 3); clear(13, end - 4); set(1, end - 3, hc); set(14, end - 4, hc); }
        set(5, 2, hl); set(6, 2, hl);
        if (style === 'halfup') { r(6, 3, 4, 1, hl); r(7, 4, 2, 1, tie); }
      }
      if (style === 'lowpony') { r(7, 9, 2, 1, tie); lock(7, 10, 9 + tail, -1, hc, 2); set(8, 10 + tail - 1, hd); }
      if (style === 'highpony') { r(7, 1, 2, 1, tie); lock(7, 2, 5 + tail, -1, hd, 2); set(7, 3, hc); set(7, 4, hc); }
      if (style === 'bun') { r(5, 0, 6, 3, hd); r(6, 0, 4, 2, hc); set(7, 0, hl); r(6, 3, 4, 1, tie); }
    } else { // side, facing left
      if (curly) { r(3, 0, 10, 2, hc); r(3, 2, 11, 2, hc); r(6, 4, 8, 6, hc); set(3, 4, hc); set(4, 4, hc); set(13, 10, hc); set(10, 10, hc); set(5, 1, hl); }
      else {
        r(4, 1, 8, 1, hc); r(3, 2, 10, 2, hc); r(7, 4, 6, 5, hc); r(8, 9, 5, 1, hd);
        set(3, 4, hc); set(4, 4, hc); set(5, 4, hc); set(6, 4, hd);
        set(5, 2, hl); set(6, 2, hl);
        if (wavy) { set(13, 5, hc); set(13, 8, hd); }
      }
      if (loose) {
        if (len === 'shoulder') { r(9, 4, 5, 7, hc); r(9, 9, 5, 2, hd); lock(14, 5, 10, 1, hc); }
        else { r(10, 4, 4, 12, hc); r(10, 13, 4, 3, hd); lock(14, 5, end, 1, hc); }
        if (style === 'halfup') set(12, 3, tie);
      } else {
        set(9, 6, skinD); set(9, 7, skinD); // the ear shows
      }
      if (style === 'lowpony') { set(13, 8, tie); lock(13, 9, 8 + tail, 1, hd, 1); set(14, 9, hc); }
      if (style === 'highpony') { set(11, 1, tie); r(12, 0, 2, 2, hc); lock(14, 2, 4 + tail, 1, hd); }
      if (style === 'bun') { r(9, 0, 4, 2, hd); r(10, 0, 2, 1, hc); set(10, 0, hl); }
    }
  };
  return { behind, front };
}

function paint(rawLook, view, arms, frame) {
  const look = normalizeLook(rawLook);
  const G = grid();
  const { set, r, g } = G;
  const dress = look.dress !== 'none' ? look.dress : null; // a dress replaces the top and the bottom
  const skin = look.skin, skinD = shade(skin, -0.12);
  const oc = dress ? look.dressColor : look.outfitColor, od = shade(oc, -0.2), ol = shade(oc, 0.25);
  const pc = look.pantsColor, pd = shade(pc, -0.2), pl = shade(pc, 0.18);
  const hat = look.hatColor, hatD = shade(hat, -0.25), hatL = shade(hat, 0.25);
  const shoe = look.shoeColor, shoeD = shade(shoe, -0.25), shoeL = shade(shoe, 0.3);
  const white = '#f7f4ee';
  const blink = view === 'front' && arms === 'down' && frame === 1;
  const bottom = look.bottom;
  const outfitId = dress ? 'dress' : look.outfit;
  const hair = hairPainter(look, view, G, skin, skinD);

  // ---- hair that falls behind the body
  hair.behind();
  if (look.acc === 'backpack' && view === 'front') { r(2, 12, 1, 5, shade(look.accColor, -0.2)); r(13, 12, 1, 5, shade(look.accColor, -0.2)); }

  // ---- legs (rows 19-22) and slim shoes (row 23)
  const longDress = dress === 'long';
  const shortDress = !!dress && !longDress;
  const longSkirt = !dress && bottom === 'longskirt';
  const legsBare = shortDress || (!dress && (bottom === 'shorts' || bottom === 'skirt'));
  if (view === 'side') {
    if (arms === 'down') { // standing, side on
      if (longDress) r(5, 19, 6, 4, oc);
      else if (longSkirt) { r(5, 19, 6, 4, pc); r(5, 22, 6, 1, pd); }
      else if (shortDress) r(7, 19, 2, 4, skin);
      else if (bottom === 'shorts') { r(6, 19, 4, 2, pc); r(7, 21, 2, 2, skin); }
      else if (bottom === 'skirt') { r(5, 19, 6, 2, pc); r(7, 21, 2, 2, skin); }
      else if (bottom === 'wide') { r(6, 19, 4, 2, pc); r(5, 21, 5, 2, pc); }
      else if (bottom === 'joggers') { r(6, 19, 4, 3, pc); r(7, 22, 2, 1, pd); }
      else if (bottom === 'capris') { r(6, 19, 4, 3, pc); r(7, 22, 2, 1, skin); }
      else { r(6, 19, 4, 4, pc); if (bottom === 'cargo') { set(8, 20, pd); set(8, 21, pd); } }
      if (look.shoes === 'boots' && !longDress && !longSkirt) r(6, 21, 4, 2, shoe);
      sideShoe(4);
    } else { // sitting, side on: thigh across the seat, shin down
      const thigh = dress ? oc : pc;
      r(3, 18, 7, 2, thigh);
      const shin = longDress ? oc : longSkirt ? pc : legsBare ? skin : pc;
      r(3, 20, 2, 3, shin);
      if (bottom === 'capris' && !dress) set(3, 22, skin), set(4, 22, skin);
      if (look.shoes === 'boots' && !longDress && !longSkirt) r(3, 21, 2, 2, shoe);
      sideShoe(1);
    }
  } else {
    if (longDress) { /* the long skirt of the dress covers the legs, painted with the torso */ }
    else if (shortDress) { r(5, 21, 2, 2, skin); r(9, 21, 2, 2, skin); }
    else if (bottom === 'shorts') { r(5, 19, 3, 2, pc); r(8, 19, 3, 2, pc); set(7, 20, pd); r(5, 21, 2, 2, skin); r(9, 21, 2, 2, skin); }
    else if (bottom === 'skirt') { r(4, 19, 8, 1, pc); r(3, 20, 10, 1, pc); [5, 8, 11].forEach((x) => set(x, 20, pd)); r(5, 21, 2, 2, skin); r(9, 21, 2, 2, skin); }
    else if (bottom === 'longskirt') { r(4, 19, 8, 1, pc); r(3, 20, 10, 2, pc); r(3, 22, 10, 1, pd); [5, 8, 11].forEach((x) => { set(x, 20, pd); set(x, 21, pd); }); }
    else if (bottom === 'wide') { r(5, 19, 3, 2, pc); r(8, 19, 3, 2, pc); r(4, 21, 4, 2, pc); r(8, 21, 4, 2, pc); r(7, 20, 1, 3, pd); set(4, 22, pd); set(11, 22, pd); }
    else if (bottom === 'joggers') { r(5, 19, 3, 3, pc); r(8, 19, 3, 3, pc); r(7, 20, 1, 2, pd); r(5, 22, 2, 1, pd); r(9, 22, 2, 1, pd); }
    else if (bottom === 'capris') { r(5, 19, 3, 3, pc); r(8, 19, 3, 3, pc); r(7, 20, 1, 2, pd); r(5, 22, 2, 1, skin); r(9, 22, 2, 1, skin); }
    else { // straight or cargo pants
      r(5, 19, 3, 4, pc); r(8, 19, 3, 4, pc); r(7, 20, 1, 3, pd);
      if (bottom === 'cargo') { set(4, 20, pd); set(4, 21, pd); set(11, 20, pd); set(11, 21, pd); set(5, 20, pl); set(10, 20, pl); }
    }
    if (look.shoes === 'boots' && !longDress && !longSkirt) { r(5, 21, 2, 2, shoe); r(9, 21, 2, 2, shoe); set(5, 21, shoeL); set(9, 21, shoeL); }
    frontShoe(4, 1); frontShoe(9, -1);
  }

  // one front-facing shoe, 3 pixels wide on the bottom row. inner: which side faces the other foot
  function frontShoe(x, inner) {
    const S = look.shoes;
    const innerX = inner > 0 ? x + 2 : x;
    if (S === 'sandals') { set(x, 23, shoe); set(x + 1, 23, skin); set(x + 2, 23, shoe); }
    else if (S === 'boots') r(x, 23, 3, 1, shoeD);
    else {
      r(x, 23, 3, 1, shoe);
      if (S === 'sneakers') set(innerX, 23, white);
      if (S === 'loafers') set(x + 1, 23, shoeL);
      if (S === 'heels') set(innerX, 23, shoeD);
      if (S === 'flats') set(x + 1, 23, shoeL);
    }
  }
  // a shoe seen from the side, toe pointing left from x
  function sideShoe(x) {
    const S = look.shoes;
    if (S === 'sandals') { for (let i = 0; i < 5; i++) set(x + i, 23, i % 2 ? skin : shoe); }
    else if (S === 'heels') { r(x, 23, 3, 1, shoe); set(x + 4, 23, shoeD); }
    else if (S === 'boots') r(x, 23, 5, 1, shoeD);
    else { r(x, 23, 5, 1, shoe); if (S === 'sneakers') set(x + 4, 23, white); if (S === 'loafers' || S === 'flats') set(x, 23, shoeL); }
  }

  // ---- torso
  const T = (fill) => {
    if (view === 'side') r(5, 12, 6, 7, fill);
    else { r(4, 12, 8, 7, fill); r(11, 12, 1, 7, od); }
  };
  if (dress === 'pinafore') { // a white shirt under the pinafore
    T(oc);
    if (view === 'front') { r(4, 12, 8, 2, white); r(6, 12, 4, 2, oc); set(7, 12, skin); set(8, 12, skin); }
  } else if (outfitId === 'overalls') {
    T(oc);
    if (view === 'front') { r(5, 15, 6, 4, pc); set(5, 13, pc); set(5, 14, pc); set(10, 13, pc); set(10, 14, pc); set(6, 16, pd); set(9, 16, pd); }
    else if (view === 'back') { r(4, 15, 8, 4, pc); set(6, 12, pc); set(6, 13, pc); set(6, 14, pc); set(9, 12, pc); set(9, 13, pc); set(9, 14, pc); }
    else r(5, 15, 6, 4, pc);
  } else T(oc);
  if (dress) {
    if (view === 'side') { r(4, 18, 8, 2, od); if (longDress && arms === 'down') r(4, 20, 8, 3, oc); }
    else if (longDress) { r(4, 18, 8, 1, od); r(3, 19, 10, 3, oc); r(3, 22, 10, 1, od); }
    else { r(4, 18, 8, 1, od); r(3, 19, 10, 1, oc); r(3, 20, 10, 1, od); }
  } else if (view !== 'side') { r(4, 18, 8, 1, pc); }

  if (view === 'front') {
    if (outfitId === 'tee') { set(7, 12, skin); set(8, 12, skin); }
    if (outfitId === 'hoodie') { r(4, 11, 2, 2, od); r(10, 11, 2, 2, od); set(6, 13, white); set(6, 14, white); set(9, 13, white); set(9, 14, white); r(5, 16, 6, 2, od); }
    if (outfitId === 'cardigan') { r(7, 12, 2, 6, white); set(6, 14, od); set(6, 16, od); set(4, 12, ol); }
    if (outfitId === 'shirt') { set(5, 12, white); set(6, 12, white); set(9, 12, white); set(10, 12, white); set(7, 12, skin); set(8, 12, skin); set(8, 14, od); set(8, 16, od); }
    if (outfitId === 'polo') { set(5, 12, ol); set(6, 12, ol); set(9, 12, ol); set(10, 12, ol); set(7, 12, skin); set(8, 12, od); set(8, 13, od); set(10, 14, '#f2cf4a'); }
    if (dress === 'sundress' || dress === 'long') { set(7, 12, skin); set(8, 12, skin); r(4, 17, 8, 1, od); }
    if (dress === 'sundress') { set(4, 12, skin); set(11, 12, skin); } // thin straps
  }
  if (view === 'back' && outfitId === 'hoodie') { r(5, 11, 6, 2, od); r(6, 13, 4, 1, od); }
  if (look.acc === 'backpack' && view === 'back') { const a = look.accColor; r(4, 12, 8, 6, a); r(5, 15, 6, 2, shade(a, -0.2)); r(4, 12, 8, 1, shade(a, 0.2)); }
  if (look.acc === 'backpack' && view === 'side') { const a = look.accColor; r(10, 12, 3, 6, a); r(10, 12, 1, 6, shade(a, -0.2)); }

  // ---- arms
  const sleeveShort = outfitId === 'tee' || outfitId === 'polo' || dress === 'sundress';
  const armCol = (k) => (dress === 'pinafore' ? (k >= 3 ? skin : white) : sleeveShort && k >= 2 ? skin : oc);
  const armColumn = (x, y0, len) => { for (let k = 0; k < len; k++) set(x, y0 + k, armCol(k)); };
  if (view === 'front') {
    if (arms === 'down') { armColumn(3, 12, 6); set(3, 18, skin); armColumn(12, 12, 6); set(12, 18, skin); }
    else if (arms === 'type') {
      armColumn(3, 12, 4); armColumn(12, 12, 4);
      set(4, 16 + frame, skin); set(3, 16, armCol(3)); set(11, 17 - frame, skin); set(12, 16, armCol(3));
    } else { // eat
      armColumn(3, 12, 4); set(3, 16, armCol(3)); set(4, 16, skin);
      if (frame === 0) { set(12, 12, armCol(0)); set(12, 11, armCol(1)); set(11, 10, armCol(3)); set(10, 10, skin); set(10, 9, '#8a5a34'); set(11, 8, '#8a5a34'); }
      else { armColumn(12, 12, 4); set(12, 16, armCol(3)); set(11, 16, skin); }
    }
  } else if (view === 'back') {
    if (arms === 'eat' && frame === 0) { armColumn(3, 12, 5); set(12, 12, armCol(0)); set(13, 11, armCol(1)); set(13, 10, armCol(3)); set(12, 9, skin); }
    else if (arms === 'type') { armColumn(3, 12 + frame, 4); armColumn(12, 13 - frame, 4); }
    else { armColumn(3, 12, 6); armColumn(12, 12, 6); }
  } else { // side, facing left
    if (arms === 'down') { armColumn(7, 12, 5); set(7, 17, skin); }
    else if (arms === 'type') { armColumn(7, 12, 3); r(4, 15, 4, 1, armCol(2)); set(3, 15 + frame, skin); }
    else if (frame === 0) { armColumn(7, 12, 2); set(6, 11, armCol(2)); set(5, 10, armCol(3)); set(4, 10, skin); set(3, 9, '#8a5a34'); set(3, 8, '#8a5a34'); }
    else { armColumn(7, 12, 3); r(4, 15, 4, 1, armCol(2)); set(3, 15, skin); }
  }

  // ---- neck & head
  set(7, 11, skinD); set(8, 11, skinD);
  r(4, 2, 8, 1, skin); r(3, 3, 10, 7, skin); r(4, 10, 8, 1, skin);
  if (view === 'front') { r(12, 3, 1, 7, skinD); }
  if (view === 'side') { set(2, 7, skin); r(12, 3, 1, 7, skinD); set(9, 6, skinD); set(9, 7, skinD); }

  // ---- face
  const ec = look.eyeColor;
  const E = look.eyes;
  if (view === 'front') {
    const open = (x, glint) => { r(x, 6, 2, 2, ec); set(glint, 6, white); };
    const shut = (x) => r(x, 7, 2, 1, ec);
    if (blink || E === 'sleepy') { shut(5); shut(9); }
    else if (E === 'dot') { r(5, 6, 1, 2, ec); r(10, 6, 1, 2, ec); }
    else if (E === 'lashes') { open(5, 6); open(9, 9); set(4, 5, ec); set(11, 5, ec); set(4, 6, ec); set(11, 6, ec); }
    else if (E === 'happy') { set(5, 6, ec); set(4, 7, ec); set(6, 7, ec); set(10, 6, ec); set(9, 7, ec); set(11, 7, ec); }
    else if (E === 'wide') { r(5, 5, 2, 3, ec); set(5, 5, white); r(9, 5, 2, 3, ec); set(9, 5, white); }
    else if (E === 'wink') { open(5, 5); shut(9); set(11, 6, ec); }
    else { open(5, 5); open(9, 9); }
    if (look.blush) { set(4, 8, mix(skin, '#ff6f7d', 0.45)); set(11, 8, mix(skin, '#ff6f7d', 0.45)); }
    if (arms !== 'eat' || frame === 1) { set(7, 9, shade(skin, -0.35)); set(8, 9, shade(skin, -0.35)); }
    else { set(7, 9, '#a8434b'); set(8, 9, '#a8434b'); }
  } else if (view === 'side') {
    if (E === 'sleepy' || E === 'happy') r(3, 7, 2, 1, ec);
    else if (E === 'dot') r(4, 6, 1, 2, ec);
    else if (E === 'wide') { r(3, 5, 2, 3, ec); set(4, 5, white); }
    else { r(3, 6, 2, 2, ec); set(4, 6, white); if (E === 'lashes') set(2, 5, ec); }
    if (look.blush) set(5, 8, mix(skin, '#ff6f7d', 0.45));
    set(3, 9, shade(skin, -0.35));
  }

  // ---- hair
  hair.front();

  // ---- glasses
  const gc = look.glassesColor || '#c4553d';
  const lensC = '#d6eef8';
  if (look.glasses !== 'none') {
    if (view === 'front') {
      const lens = (x0) => {
        if (look.glasses === 'shades') { r(x0, 5, 4, 1, gc); r(x0, 6, 4, 2, '#26334a'); set(x0 + 1, 6, '#5d7aa3'); }
        else {
          r(x0, 5, 4, 1, gc); r(x0, 8, 4, 1, gc); r(x0, 6, 1, 2, gc); r(x0 + 3, 6, 1, 2, gc);
          if (look.glasses === 'round') { G.clear(x0, 5); G.clear(x0 + 3, 5); G.clear(x0, 8); G.clear(x0 + 3, 8); set(x0, 5, skin); set(x0 + 3, 5, skin); set(x0, 8, skin); set(x0 + 3, 8, skin); set(x0 + 1, 5, gc); set(x0 + 2, 5, gc); }
          if (look.eyes === 'sleepy' || blink) { set(x0 + 1, 6, lensC); set(x0 + 2, 6, lensC); }
        }
      };
      lens(4); lens(8);
      set(3, 6, gc); set(12, 6, gc);
    } else if (view === 'back') { set(3, 6, gc); set(12, 6, gc); }
    else {
      if (look.glasses === 'shades') { r(2, 5, 4, 1, gc); r(2, 6, 4, 2, '#26334a'); }
      else { r(2, 5, 4, 1, gc); r(2, 8, 4, 1, gc); r(2, 6, 1, 2, gc); r(5, 6, 1, 2, gc); }
      r(6, 6, 3, 1, gc);
    }
  }

  // ---- accessories worn on the chest
  if (view === 'front') {
    const a = look.accColor;
    if (look.acc === 'tie') { set(7, 12, a); set(8, 12, a); r(7, 13, 2, 4, shade(a, -0.1)); set(7, 17, shade(a, -0.3)); }
    if (look.acc === 'scarf') { r(4, 11, 8, 2, a); r(9, 13, 2, 3, shade(a, -0.15)); set(6, 11, shade(a, 0.25)); }
    if (look.acc === 'lanyard') { set(5, 12, a); set(6, 13, a); set(10, 12, a); set(9, 13, a); r(7, 14, 2, 3, white); set(7, 15, '#4f86d9'); }
    if (look.acc === 'backpack') { r(4, 12, 1, 5, shade(a, -0.2)); r(11, 12, 1, 5, shade(a, -0.2)); }
  } else if (view === 'side') {
    const a = look.accColor;
    if (look.acc === 'scarf') { r(5, 11, 5, 2, a); r(4, 13, 2, 3, shade(a, -0.15)); }
    if (look.acc === 'tie') { r(5, 12, 1, 4, a); }
    if (look.acc === 'lanyard') { set(5, 13, a); r(4, 14, 2, 2, white); }
  } else if (look.acc === 'scarf') { r(4, 11, 8, 2, look.accColor); }

  // ---- hats
  const HAT = look.hat;
  if (HAT !== 'none') {
    const side = view === 'side';
    if (HAT === 'beanie') { r(3, 1, 10, 3, hat); r(3, 3, 10, 1, hatD); r(7, 0, 2, 1, hatL); [4, 6, 8, 10].forEach((x) => set(x, 2, hatD)); }
    if (HAT === 'cap') {
      r(4, 0, 8, 1, hat); r(3, 1, 10, 3, hat); set(5, 1, hatL);
      if (view === 'front') r(2, 4, 12, 1, hatD);
      else if (side) r(0, 4, 5, 1, hatD);
      else { r(6, 3, 4, 1, hatD); }
    }
    if (HAT === 'bucket') { r(4, 0, 8, 1, hat); r(3, 1, 10, 3, hat); r(1, 4, 14, 1, hatD); set(5, 1, hatL); r(3, 3, 10, 1, shade(hat, -0.1)); }
    if (HAT === 'beret') { r(3, 0, 9, 2, hat); r(2, 2, 11, 1, hatD); set(12, 1, hat); set(4, 0, hatL); }
    if (HAT === 'headphones') {
      const hp = '#3a3f4b';
      r(4, 0, 8, 1, hp);
      if (view === 'front' || view === 'back') { set(3, 1, hp); set(12, 1, hp); r(2, 2, 1, 3, hp); r(13, 2, 1, 3, hp); r(1, 5, 2, 3, hat); r(13, 5, 2, 3, hat); }
      else { r(8, 1, 1, 4, hp); r(8, 5, 3, 3, hat); }
    }
    if (HAT === 'flower') {
      const fx = side ? 10 : view === 'back' ? 4 : 11;
      set(fx, 2, '#ec8fb8'); set(fx - 1, 3, '#ec8fb8'); set(fx + 1, 3, '#ec8fb8'); set(fx, 4, '#ec8fb8'); set(fx, 3, '#f2cf4a');
    }
    if (HAT === 'catears') {
      const ear = (x, inner) => { set(x, 0, hat); set(x, 1, hat); set(x + 1, 1, hat); if (view !== 'back') set(x + (inner ? 1 : 0), 1, '#f6a6c1'); };
      ear(3, true); ear(11, false); set(12, 0, hat); G.clear(11, 0);
    }
    if (HAT === 'crown') { const gold = '#f2c744'; r(4, 1, 8, 2, gold); set(4, 0, gold); set(7, 0, gold); set(8, 0, gold); set(11, 0, gold); set(7, 1, '#e2574c'); set(5, 2, shade(gold, -0.25)); set(10, 2, shade(gold, -0.25)); }
  }

  // ---- pencil touch-ups (front view only, they map 1:1 onto the 16x24 grid)
  if (view === 'front' && look.pencil) {
    for (const [k, c] of Object.entries(look.pencil)) {
      const [x, y] = k.split(',').map(Number);
      if (c === 'erase') G.clear(x, y); else set(x, y, c);
    }
  }
  return g;
}

/** Paint one pose to an outlined 18x26 canvas. */
export function renderPose(look, view = 'front', arms = 'down', frame = 0) {
  const g = paint(look, view, arms, frame);
  const c = makeCanvas(16, 24);
  const ctx = c.getContext('2d');
  g.forEach((col, i) => { if (col) { ctx.fillStyle = col; ctx.fillRect(i % 16, Math.floor(i / 16), 1, 1); } });
  return outlined(c);
}

/** Raw 16x24 colour grid of the front pose, for the pixel pencil editor. */
export function frontGrid(look, withPencil = true) {
  return paint(withPencil ? look : { ...look, pencil: {} }, 'front', 'down', 0);
}

export const FRAMES = [
  ['stand', 'front', 'down'], ['sitF', 'front', 'type'], ['eatF', 'front', 'eat'],
  ['sitB', 'back', 'type'], ['eatB', 'back', 'eat'], ['sitS', 'side', 'type'], ['eatS', 'side', 'eat'],
  ['standB', 'back', 'down'], ['standS', 'side', 'down'],
];

/** One sprite sheet per player: every pose, 2 frames each, in a single row. */
export function renderSheet(look) {
  const sheet = makeCanvas(CHAR_W * FRAMES.length * 2, CHAR_H);
  const ctx = sheet.getContext('2d');
  FRAMES.forEach(([, view, arms], i) => {
    for (let f = 0; f < 2; f++) ctx.drawImage(renderPose(look, view, arms, f), (i * 2 + f) * CHAR_W, 0);
  });
  return sheet;
}

/** Just the head, for avatars in lists. */
export function renderHead(look, scale = 3) {
  const pose = renderPose(look, 'front', 'down', 0);
  const c = makeCanvas(CHAR_W * scale, 14 * scale);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(pose, 0, 0, CHAR_W, 14, 0, 0, CHAR_W * scale, 14 * scale);
  return c;
}
