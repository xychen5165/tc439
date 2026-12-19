// The page background: plain scenery, the way it looks outside right now. Sky, the lake with
// its wooded far shore, and trees spread over an open field. It follows real time and the
// live weather for the office (the same Open-Meteo reading as the TV):
//   - clear: blue sky and the sun; partly cloudy: a few clouds; cloudy, fog, rain, snow and
//     storms: a grey overcast sky (darker for storms, hazy for fog), no sun;
//   - falling snow or rain, lightning in storms, a few birds when it's dry (not in winter);
//   - day or night (dark sky, and the moon and stars when it's clear);
//   - the season: a frozen lake, snow and bare trees in winter (snow on the ground whenever it's
//     snowing), blossoms in spring, green in summer, colours in fall.
// The sun and moon go in whichever side of the window the office isn't covering.
// Drawn small (one pixel = PX screen pixels) and scaled up crisply, like the game.
import { makeCanvas, rect, px, rng, mix } from '../pixel.js';
import { currentSeason } from '../state.js';
import { weatherNow } from '../weather.js';

const PX = 4;
const LEAVES = {
  spring: ['#8fd06e', '#f2b8cf', '#7cc46a', '#f7d3e0'],
  summer: ['#4f8f45', '#5fa352', '#3f7a3a', '#6aa85a'],
  fall: ['#e2702e', '#f2b33a', '#c9452e', '#d98f2b'],
};
const GREY = ['cloudy', 'fog', 'rain', 'drizzle', 'snow', 'storm'];
// what falls, and how: snow drifts down; drizzle is slow fine dots; rain falls in streaks; a
// storm's rain is long, fast and blown sideways
const FALLING = {
  snow: { fall: 1, drift: 0, len: 1, col: '#ffffff' },
  drizzle: { fall: 1.6, drift: -0.1, len: 1, col: '#c9dcec' },
  rain: { fall: 4.5, drift: -0.4, len: 3, col: '#9fc0e0' },
  storm: { fall: 7, drift: -1.4, len: 4, col: '#b8cde0' },
};

/** Is it daytime? The live weather knows; otherwise guess from the clock. */
function isDay() {
  const w = weatherNow();
  if (w && typeof w.isDay === 'boolean') return w.isDay;
  const h = new Date().getHours();
  return h >= 7 && h < 17;
}

/** Where the sun or moon can be seen: the middle of the widest strip beside the office. */
function skySpot() {
  const g = document.querySelector('#game canvas');
  const r = g && g.getBoundingClientRect();
  if (!r || !r.width) return { x: 0.12, y: 0.22 };
  const left = r.left, right = window.innerWidth - r.right;
  const x = left >= right ? left / 2 : r.right + right / 2;
  return { x: x / window.innerWidth, y: Math.min(0.3, (r.top + 70) / window.innerHeight) };
}

function pine(ctx, x, y, s, snow) { // an evergreen; (x, y) = its foot
  rect(ctx, x, y - 2, 2, 2, '#5d4636');
  for (let k = 0; k < 3; k++) {
    const ty = y - 2 - k * Math.round(s * 0.6), hw = Math.round(s * (1 - k * 0.25));
    for (let j = 0; j < s; j++) {
      const w = Math.max(1, Math.round((hw * (j + 1)) / s));
      rect(ctx, x + 1 - w, ty - s + j, w * 2, 1, j < 2 && snow ? '#f4f6f8' : j % 3 === 0 ? '#2f6a3a' : '#3d7a45');
    }
  }
}

function leafy(ctx, r, x, y, s, season, snow) { // a broadleaf tree: bare in winter
  rect(ctx, x, y - s, 2, s, '#6d4d33');
  if (season === 'winter') {
    for (let k = 0; k < 6; k++) {
      const len = 2 + (k % 3), by = y - s - 1 - k * 2, dir = k % 2 ? 1 : -1;
      for (let i = 1; i <= len; i++) px(ctx, x + (dir > 0 ? 1 : 0) + dir * i, by - Math.floor(i / 2), '#6d4d33');
      if (snow) px(ctx, x + (dir > 0 ? 1 : 0) + dir * len, by - Math.floor(len / 2) - 1, '#ffffff');
    }
    rect(ctx, x, y - s - 13, 2, 13, '#6d4d33');
    return;
  }
  const leaves = LEAVES[season], rad = s;
  for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
    if (dx * dx + dy * dy > rad * rad) continue;
    px(ctx, x + 1 + dx, y - s - rad + dy, leaves[Math.floor(r() * leaves.length)]);
  }
}

/**
 * Paint the scenery. o: { season, day, kind (the weather: clear, partly, cloudy, fog, drizzle,
 * rain, snow, storm), spot: { x, y } as fractions of the window, for the sun or moon }.
 */
export function paint(W, H, o = {}) {
  const season = o.season || currentSeason();
  const day = o.day ?? isDay();
  const kind = o.kind || 'clear';
  const spot = o.spot || { x: 0.12, y: 0.22 };
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const r = rng(439);
  const grey = GREY.includes(kind);
  const winter = season === 'winter' || kind === 'snow';
  const shore = Math.round(H * 0.42), field = Math.round(H * 0.56);

  // the sky: blue, or grey when it's overcast; navy at night
  let top, low;
  if (day) {
    if (kind === 'storm') { top = '#5d6672'; low = '#8a939e'; }
    else if (grey) { top = '#97a3b0'; low = '#d3d9de'; }
    else { top = '#5fb2ea'; low = winter ? '#e4f1f8' : '#d6f1fc'; }
  } else { top = grey ? '#1c2233' : '#0f1a33'; low = grey ? '#38405a' : '#2c3d63'; }
  const steps = 7;
  for (let y = 0; y < shore; y++) {
    const t = (y / shore) * (steps - 1), band = Math.floor(t), frac = t - band;
    const a = mix(top, low, band / (steps - 1)), b = mix(top, low, Math.min(1, (band + 1) / (steps - 1)));
    for (let x = 0; x < W; x++) px(ctx, x, y, frac > 0.5 && (x + y) % 2 ? b : a);
  }
  const sx = Math.round(spot.x * W), sy = Math.round(spot.y * H);
  if (!grey && day) { // the sun, only when the sky is clear or partly clear
    for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
      const d = Math.hypot(dx, dy);
      if (d <= 5) px(ctx, sx + dx, sy + dy, winter ? '#fff8d6' : '#fff3a6');
      else if (d <= 6.4 && (dx + dy) % 2 === 0) px(ctx, sx + dx, sy + dy, '#ffe680');
    }
  } else if (!grey) { // a clear night: stars and the moon
    for (let k = 0; k < W / 3; k++) px(ctx, Math.floor(r() * W), Math.floor(r() * shore * 0.85), r() < 0.3 ? '#ffffff' : '#9fb0d0');
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      if (Math.hypot(dx, dy) <= 5 && Math.hypot(dx - 2, dy + 1) > 4) px(ctx, sx + dx, sy + dy, '#f4f0d8');
    }
  }
  // clouds: none when clear, a few when partly cloudy, a heavy layer when overcast
  const nClouds = kind === 'clear' ? 0 : kind === 'partly' ? Math.max(2, Math.round(W / 110)) : Math.round(W / 30);
  const cloudCol = !day ? (grey ? '#2a3147' : '#3e4f75') : kind === 'storm' ? '#4c535e' : grey ? '#b9c1ca' : '#ffffff';
  for (let i = 0; i < nClouds; i++) {
    const x = Math.round((i + r() * 0.8) * (W / Math.max(1, nClouds))) - 6, y = Math.round(2 + r() * shore * (grey ? 0.55 : 0.3)), w = 18 + Math.round(r() * (grey ? 28 : 14));
    rect(ctx, x, y + 3, w, 4, cloudCol);
    rect(ctx, x + 3, y + 1, Math.round(w * 0.35), 3, cloudCol);
    rect(ctx, x + Math.round(w * 0.45), y, Math.round(w * 0.3), 4, cloudCol);
    if (grey) rect(ctx, x + 1, y + 7, w - 2, 1, mix(cloudCol, '#000000', 0.12));
  }

  // the far shore: a soft line of wooded hills
  const far = winter ? (day ? '#9aa9a4' : '#3c4a5a') : season === 'fall' ? '#a9a06a' : '#6f9a6a';
  for (let x = 0; x < W; x++) {
    const h = 4 + Math.round(2 * Math.sin(x / 15) + Math.sin(x / 6));
    rect(ctx, x, shore - h, 1, h + 1, far);
    if (winter && x % 3 === 0) px(ctx, x, shore - h, day ? '#e8eef2' : '#7f8ea6');
  }
  // the lake: open water, or frozen in winter (with its own random numbers: see the ripples)
  if (winter) frozenLake(ctx, rng(31), W, shore, field, day, !grey ? sx : null);
  else {
    const lakeTop = grey ? '#7f9cb4' : '#6aa6d6', lakeLow = grey ? '#5f7f99' : '#3f7fbf';
    for (let y = shore + 1; y < field; y++) rect(ctx, 0, y, W, 1, day ? mix(lakeTop, lakeLow, (y - shore) / (field - shore)) : mix('#2a3a5a', '#1f2c47', (y - shore) / (field - shore)));
  }
  // the ripples (open water only; worked out every season so the trees stay put all year)
  for (let k = 0; k < W / 5; k++) {
    const x = Math.floor(r() * W), y = shore + 2 + Math.floor(r() * (field - shore - 3)), w = 2 + Math.floor(r() * 4);
    if (!winter) rect(ctx, x, y, w, 1, day ? '#d6ebf7' : '#3d5078');
  }
  if (!winter && !day && !grey) moonReflection(ctx, rng(47), sx, shore + 1, field, true);

  // the field on our side
  const groundA = winter ? '#eef3f6' : season === 'fall' ? '#8a9a5a' : '#6aa85a';
  const groundB = winter ? '#dbe5ec' : season === 'fall' ? '#7a8a4c' : '#5f9a50';
  for (let y = field; y < H; y++) rect(ctx, 0, y, W, 1, day ? mix(groundA, groundB, (y - field) / (H - field)) : mix('#3a4766', '#2c3752', (y - field) / (H - field)));
  for (let k = 0; k < (W * (H - field)) / 12; k++) px(ctx, Math.floor(r() * W), field + Math.floor(r() * (H - field)), winter ? (day ? '#ffffff' : '#4d5a7a') : mix(groundA, '#000000', 0.12));

  // trees: taking turns left and right, at random spots in two mirror-image strips along the
  // sides (the office sits in the middle)
  const SIDE = 0.2; // (each strip's width, as a share of the screen)
  const spots = [];
  for (let k = 0; k < Math.round(W / 22); k++) {
    const t = r() * SIDE;
    const fx = k % 2 === 0 ? t : 1 - t;
    spots.push([Math.round(fx * W), field + 4 + Math.floor(r() * (H - field - 6))]);
  }
  spots.sort((a, b) => a[1] - b[1]).forEach(([x, y], i) => {
    const s = 5 + Math.round(((y - field) / (H - field)) * 4);
    if (i % 3 === 0 || (winter && i % 2 === 0)) pine(ctx, x, y, s, winter);
    else leafy(ctx, r, x, y, s, season === 'winter' ? 'winter' : season, winter);
  });

  if (kind === 'fog') { ctx.save(); ctx.globalAlpha = 0.35; rect(ctx, 0, 0, W, H, day ? '#e6eaee' : '#4a5368'); ctx.restore(); }
  return { canvas: c, sky: shore, day, kind };
}

/**
 * The moon's reflection on the lake: broken, glinting streaks below the crescent, widening
 * toward us. On open water (water: true) it's more broken and spreads wider, like it's rippling.
 */
function moonReflection(ctx, r, moonX, top, field, water) {
  const h = field - top, cx = moonX - 2; // (the crescent's lit side is left of the moon's center)
  for (let y = top + 1; y < field - 1; y++) {
    const f = (y - top) / h; // 0 at the far shore, 1 at ours
    if (r() < (water ? 0.4 : 0.3)) continue;
    const w = 2 + Math.round(f * (water ? 8 : 6) + r() * 3);
    const x = cx - Math.floor(w / 2) + Math.round((r() - 0.5) * (1 + f * (water ? 6 : 3)));
    rect(ctx, x, y, w, 1, mix('#e9e4c4', water ? '#7d90b4' : '#a9b8d4', f)); // (the moon's cream, cooling toward us)
    if (r() < 0.25) px(ctx, x + Math.floor(r() * w), y, '#fffbe6');
  }
}

/**
 * The lake in winter, frozen over: ice, drifted snow, cracks, a snowy rim along the shores and
 * glints of light. At night the ice is a glassy blue, lighter than the snowy ground, and on a
 * clear night (moonX: the moon's x) the moon is reflected in it.
 */
function frozenLake(ctx, r, W, shore, field, day, moonX = null) {
  const top = shore + 1, h = field - top;
  if (h <= 0) return;
  const iceTop = day ? '#d7e6ef' : '#5d7298', iceLow = day ? '#bcd2e0' : '#4b5e84';
  for (let y = top; y < field; y++) rect(ctx, 0, y, W, 1, mix(iceTop, iceLow, (y - top) / h));
  if (!day && moonX != null) moonReflection(ctx, r, moonX, top, field, false);
  // drifted snow (fewer at night, so the ice doesn't look like the speckled ground)
  const snow = day ? '#f2f7fa' : '#71829f';
  for (let k = 0; k < W / (day ? 24 : 60); k++) {
    const x = Math.floor(r() * W), y = top + Math.floor(r() * h), w = 8 + Math.floor(r() * 22);
    rect(ctx, x, y, w, 1, snow);
    if (y + 1 < field) rect(ctx, x + 2, y + 1, Math.max(2, w - 5), 1, snow);
  }
  // cracks, zigzagging
  const crack = day ? '#8fa9bb' : '#2c3850';
  for (let k = 0; k < W / 40; k++) {
    let x = Math.floor(r() * W), y = top + 1 + Math.floor(r() * Math.max(1, h - 2));
    const steps = 4 + Math.floor(r() * 6), dir = r() < 0.5 ? -1 : 1;
    for (let s = 0; s < steps; s++) {
      px(ctx, x, y, crack);
      x += dir;
      const dy = r() < 0.35 ? (r() < 0.5 ? -1 : 1) : 0;
      if (y + dy > top && y + dy < field - 1) y += dy;
      if (r() < 0.15) px(ctx, x, y + (r() < 0.5 ? -1 : 1), crack); // a tiny branch
    }
  }
  // the shores: a rim of snow (solid along ours at night, so the lake has a clear edge)
  const rim = day ? '#ffffff' : '#8d9cb8';
  for (let x = 0; x < W; x++) {
    if (r() < 0.8) px(ctx, x, top, rim);
    if (day ? r() < 0.6 : true) px(ctx, x, field - 1, rim);
  }  // the ice catching the light (by day): short bright streaks
  if (day) for (let k = 0; k < W / 30; k++) rect(ctx, Math.floor(r() * W), top + 1 + Math.floor(r() * Math.max(1, h - 2)), 2 + Math.floor(r() * 3), 1, '#ffffff');
}

export function startScenery() {
  const view = makeCanvas(1, 1);
  view.id = 'scenery';
  view.setAttribute('aria-hidden', 'true');
  document.body.prepend(view);
  const ctx = view.getContext('2d');
  let bg = null, W = 0, H = 0, birds = [], drops = [], tick = 0, key = '', still = false;
  let flash = 0, bolt = []; // thunderstorms: frames left of a lightning flash, and the bolt's path

  const now = () => {
    const w = weatherNow();
    const spot = skySpot();
    return { season: currentSeason(), day: isDay(), kind: w ? w.kind : 'clear', spot, W: Math.ceil(window.innerWidth / PX), H: Math.ceil(window.innerHeight / PX) };
  };
  const keyOf = (n) => `${n.season}:${n.day}:${n.kind}:${n.W}x${n.H}:${Math.round(n.spot.x * 50)},${Math.round(n.spot.y * 50)}`;
  const build = () => {
    const n = now();
    key = keyOf(n);
    W = n.W; H = n.H;
    view.width = W; view.height = H;
    ctx.imageSmoothingEnabled = false;
    bg = paint(W, H, n);
    const r = rng(7);
    birds = bg.day && !GREY.includes(bg.kind) && n.season !== 'winter' ? Array.from({ length: 3 }, (_, i) => ({ x: r() * W, y: 6 + r() * bg.sky * 0.5, speed: 0.35 + r() * 0.35, phase: i })) : [];
    const falling = !!FALLING[bg.kind];
    // how thick it comes down (one drop per this many pixels)
    const per = { drizzle: 2200, rain: 450, storm: 220, snow: 700 }[bg.kind] || 700;
    drops = falling ? Array.from({ length: Math.round((W * H) / per) }, () => ({ x: r() * W, y: r() * H, s: 0.3 + r() * 0.5 })) : [];
    flash = 0;
    still = !falling && !birds.length; // nothing moves: draw it once and leave it
    ctx.drawImage(bg.canvas, 0, 0);
  };
  const frame = () => {
    if (document.hidden || !bg || still) return;
    ctx.drawImage(bg.canvas, 0, 0);
    tick++;
    const look = FALLING[bg.kind];
    if (look) {
      for (const f of drops) {
        f.y += f.s * look.fall;
        f.x += bg.kind === 'snow' ? Math.sin((tick + f.y) / 14) * 0.2 : look.drift;
        if (f.y > H) { f.y = -look.len; f.x = Math.random() * (W + 20); }
        if (look.len === 1) px(ctx, Math.round(f.x), Math.round(f.y), look.col);
        else for (let k = 0; k < look.len; k++) px(ctx, Math.round(f.x - (look.drift * k) / 2), Math.round(f.y - k), look.col); // (slanted with the wind)
      }
    }
    // thunderstorms: now and then lightning forks down from the clouds and the sky flashes white
    if (bg.kind === 'storm') {
      if (!flash && Math.random() < 0.015) { // about every 8 seconds
        flash = 4;
        bolt = [];
        let x = Math.round(W * (0.1 + Math.random() * 0.8)), y = 0;
        const end = Math.round(bg.sky * (0.6 + Math.random() * 0.4));
        while (y < end) { bolt.push([x, y]); y += 2; x += Math.round(Math.random() * 4 - 2); }
      }
      if (flash) {
        ctx.save();
        ctx.globalAlpha = flash >= 3 ? 0.35 : 0.15; // the flash, fading
        rect(ctx, 0, 0, W, H, '#ffffff');
        ctx.restore();
        if (flash >= 2) bolt.forEach(([x, y], i) => { rect(ctx, x, y, 1, 2, '#fffbe0'); if (i && i % 7 === 0) px(ctx, x + 1, y + 1, '#fffbe0'); });
        flash--;
      }
    }
    for (const b of birds) {
      b.x += b.speed;
      if (b.x > W + 4) { b.x = -4; b.y = 6 + Math.random() * bg.sky * 0.5; }
      const x = Math.round(b.x), y = Math.round(b.y + Math.sin((tick + b.phase * 7) / 9));
      const up = Math.floor((tick + b.phase) / 3) % 2 === 0;
      const ink = '#2b2131';
      px(ctx, x, y, ink); px(ctx, x - 1, y, ink); px(ctx, x + 1, y, ink);
      px(ctx, x - 2, up ? y - 1 : y + 1, ink); px(ctx, x + 2, up ? y - 1 : y + 1, ink);
    }
  };
  build();
  frame();
  setInterval(frame, 120);
  // repaint when anything changes: the weather arrives or changes, day turns to night, the
  // season changes, the window is resized, or the office moves (so the sun stays in view)
  setInterval(() => { if (keyOf(now()) !== key) build(); }, 2000);
}
