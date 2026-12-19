export const $ = (sel) => document.querySelector(sel);

export function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    e.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}

export function toast(msg, ms = 2800) {
  const t = el('div', { class: 'toast' }, msg);
  $('#toasts').append(t);
  setTimeout(() => t.remove(), ms);
}

export function showScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => { s.hidden = s.id !== id; });
}

export function closePop() { $('#pop').hidden = true; }

// Pressing anywhere outside the small card closes it, like its ×. (Caught before anything else
// sees the press, so clicking another thing on the map closes this card and opens that one. A
// yes / no question or a "Go?" box asked from the card doesn't count as outside.)
document.addEventListener('pointerdown', (e) => {
  const p = $('#pop');
  if (!p || p.hidden || p.contains(e.target)) return;
  if (e.target.closest && e.target.closest('#confirm, .center-note')) return;
  closePop();
}, true);

/** Show a small card near a point on screen (client coordinates). */
export function openPop(x, y, ...content) {
  const p = $('#pop');
  p.innerHTML = '';
  p.classList.remove('small'); // (a small card adds it back after opening)
  const close = el('button', { class: 'close', title: 'Close' }, '×');
  close.onclick = closePop;
  p.append(close, ...content);
  p.hidden = false;
  const w = p.offsetWidth, h = p.offsetHeight;
  p.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, x + 12))}px`;
  p.style.top = `${Math.max(8, Math.min(window.innerHeight - h - 8, y - 20))}px`;
}

export function openModal(...content) {
  const m = $('#modal');
  m.innerHTML = '';
  const panel = el('div', { class: 'panel' });
  const close = el('button', { class: 'close pop-close btn small', style: 'position:absolute;top:10px;right:10px' }, 'Close');
  close.onclick = closeModal;
  panel.append(close, ...content);
  m.append(panel);
  m.hidden = false;
  m.onclick = (e) => { if (e.target === m) closeModal(); };
}
export function closeModal() { $('#modal').hidden = true; }

export function canvasFrom(src, w, h) {
  const c = el('canvas', { width: w || src.width, height: h || src.height });
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, Math.floor(((w || src.width) - src.width) / 2), Math.floor(((h || src.height) - src.height) / 2));
  return c;
}

// Phaser listens for presses on the whole window, so a press on an HTML card
// floating over the game would also "click" the farm underneath it. Stop that.
export function shieldFromGame(node) {
  ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach((t) => node.addEventListener(t, (e) => e.stopPropagation()));
}

/**
 * A yes / no question that sits on top of everything (even an open modal).
 * Resolves to true for yes. Used before anything that can't be undone, like buying.
 */
export function confirmBox({ title, body = '', yes = 'Yes', no = 'No', icon = null }) {
  return new Promise((resolve) => {
    const box = $('#confirm');
    box.innerHTML = '';
    const done = (v) => { box.hidden = true; document.removeEventListener('keydown', onKey, true); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
    const yb = el('button', { class: 'btn primary' }, yes);
    const nb = el('button', { class: 'btn' }, no);
    yb.onclick = () => done(true);
    nb.onclick = () => done(false);
    box.append(el('div', { class: 'panel confirm' }, icon || '', el('h3', {}, title), body ? el('p', {}, body) : '', el('div', { class: 'row center' }, nb, yb)));
    box.onclick = (e) => { if (e.target === box) done(false); };
    box.hidden = false;
    document.addEventListener('keydown', onKey, true);
    yb.focus();
  });
}
