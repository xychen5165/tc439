// A tiny event bus so the Phaser scenes and the HTML interface can talk.
const handlers = new Map();
export const bus = {
  on(evt, fn) { if (!handlers.has(evt)) handlers.set(evt, new Set()); handlers.get(evt).add(fn); return () => handlers.get(evt).delete(fn); },
  emit(evt, data) { (handlers.get(evt) || []).forEach((fn) => fn(data)); },
};

// Labels drawn as HTML on top of the canvas so names stay sharp and readable.
// Scenes give positions in game pixels; we convert them to screen pixels.
let labels = [];
let gameW = 480, gameH = 288;
export function setLabels(list, w = 480, h = 288) { labels = list; gameW = w; gameH = h; layoutLabels(); }
export function layoutLabels() {
  const layer = document.getElementById('overlay');
  const canvas = document.querySelector('#game canvas');
  if (!layer || !canvas) return;
  const cr = canvas.getBoundingClientRect();
  const lr = layer.getBoundingClientRect();
  const s = cr.width / gameW;
  layer.innerHTML = '';
  const placed = [];
  // lowest tags first; a tag that would cover one already placed moves up above it
  [...labels].sort((a, b) => b.y - a.y).forEach((l) => {
    const el = document.createElement('div');
    el.className = 'tag ' + (l.cls || '');
    el.innerHTML = l.html;
    el.style.left = `${cr.left - lr.left + l.x * s}px`;
    let top = cr.top - lr.top + l.y * s;
    el.style.top = `${top}px`;
    if (l.onClick) { el.classList.add('clickable'); el.addEventListener('click', l.onClick); }
    layer.appendChild(el);
    if (!/\bname\b/.test(l.cls || '')) return;
    for (let tries = 0; tries < 8; tries++) {
      const r = el.getBoundingClientRect();
      const hit = placed.find((p) => r.left < p.right - 2 && r.right > p.left + 2 && r.top < p.bottom - 1 && r.bottom > p.top + 1);
      if (!hit) break;
      top -= r.bottom - hit.top + 1;
      el.style.top = `${top}px`;
    }
    placed.push(el.getBoundingClientRect());
  });
}

/** A banner across the top of the game (the team meeting), or '' to hide it. */
export function setBanner(text) {
  const b = document.getElementById('banner');
  if (!b) return;
  b.textContent = text;
  b.hidden = !text;
}
export function gameToScreen(x, y) {
  const canvas = document.querySelector('#game canvas');
  const stage = document.querySelector('.stage');
  const cr = canvas.getBoundingClientRect(), sr = stage.getBoundingClientRect();
  const s = cr.width / gameW;
  return { x: cr.left - sr.left + x * s, y: cr.top - sr.top + y * s };
}
window.addEventListener('resize', () => setTimeout(layoutLabels, 30));
