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
  for (const l of labels) {
    const el = document.createElement('div');
    el.className = 'tag ' + (l.cls || '');
    el.innerHTML = l.html;
    el.style.left = `${cr.left - lr.left + l.x * s}px`;
    el.style.top = `${cr.top - lr.top + l.y * s}px`;
    if (l.onClick) { el.classList.add('clickable'); el.addEventListener('click', l.onClick); }
    layer.appendChild(el);
  }
}
export function gameToScreen(x, y) {
  const canvas = document.querySelector('#game canvas');
  const stage = document.querySelector('.stage');
  const cr = canvas.getBoundingClientRect(), sr = stage.getBoundingClientRect();
  const s = cr.width / gameW;
  return { x: cr.left - sr.left + x * s, y: cr.top - sr.top + y * s };
}
window.addEventListener('resize', () => setTimeout(layoutLabels, 30));
