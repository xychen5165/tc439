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

/** Show a small card near a point on screen (client coordinates). */
export function openPop(x, y, ...content) {
  const p = $('#pop');
  p.innerHTML = '';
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
