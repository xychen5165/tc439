// The whiteboard on the office wall: click it to write or draw on it.
// You draw on the board's real pixels (50 x 26, shown big here), and typed words use the same
// little pixel font as the room's signs, so what you see here is exactly what shows on the wall,
// sharp. Everything stays on the board until midnight, then it starts clean the next day.
// For now it lives in this browser; with shared play everyone will see the same board.
import { whiteboardToday, setWhiteboard } from '../state.js';
import { WHITEBOARD } from '../room.js';
import { tinyText, tinyWidth } from '../pixel.js';
import { el, openModal, closeModal, toast, confirmBox } from './dom.js';

const W = WHITEBOARD.board.w, H = WHITEBOARD.board.h, ZOOM = 12;
const PAPER = '#fbfbf8';
const MARKERS = [['#2c2230', 'Black'], ['#3b6ea8', 'Blue'], ['#e2574c', 'Red'], ['#3f8a45', 'Green']];

/** Break text into lines that fit from x to the right edge of the board (4 px per letter). */
function wrap(text, x) {
  const max = Math.max(1, Math.floor((W - x + 1) / 4));
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (next.length <= max) { line = next; continue; }
    if (line) lines.push(line);
    line = word;
    while (line.length > max) { lines.push(line.slice(0, max)); line = line.slice(max); }
  }
  if (line) lines.push(line);
  return lines;
}

export function openWhiteboard() {
  const board = el('canvas', { class: 'wb-canvas', width: W, height: H });
  const ctx = board.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  const today = whiteboardToday();
  if (today) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0); img.src = today; }

  let pen = MARKERS[0][0], size = 1, last = null;
  const dot = (x, y) => {
    ctx.fillStyle = pen === 'erase' ? PAPER : pen;
    const s = pen === 'erase' ? 3 : size;
    ctx.fillRect(Math.floor(x - (s - 1) / 2), Math.floor(y - (s - 1) / 2), s, s);
  };
  const line = (a, b) => { // a straight run of dots, so fast strokes don't break up
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
    for (let i = 0; i <= n; i++) dot(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n);
  };
  const at = (e) => { const r = board.getBoundingClientRect(); return [Math.floor(((e.clientX - r.left) / r.width) * W), Math.floor(((e.clientY - r.top) / r.height) * H)]; };

  // typed words: type, then click where the first letter goes
  const text = el('input', { maxlength: 60, placeholder: 'Type here, then click the board where it goes' });
  const writeAt = (x, y) => {
    ctx.fillStyle = PAPER;
    wrap(text.value.trim(), x).forEach((l, i) => {
      if (y + i * 6 + 5 > H) return;
      ctx.fillRect(x - 1, y + i * 6 - 1, tinyWidth(l) + 2, 7); // a clean patch behind the letters
      tinyText(ctx, l, x, y + i * 6, pen === 'erase' ? MARKERS[0][0] : pen);
    });
    text.value = '';
  };

  board.onpointerdown = (e) => {
    const p = at(e);
    if (text.value.trim()) { writeAt(Math.min(p[0], W - 4), Math.min(p[1], H - 5)); return; }
    board.setPointerCapture(e.pointerId); last = p; dot(...last);
  };
  board.onpointermove = (e) => { if (!last) return; const p = at(e); line(last, p); last = p; };
  board.onpointerup = () => { last = null; };

  const tools = el('div', { class: 'row' });
  const drawTools = () => {
    tools.innerHTML = '';
    MARKERS.forEach(([c, name]) => {
      const b = el('button', { class: 'swatch', style: `background:${c}`, title: `${name} marker`, 'aria-pressed': String(pen === c) });
      b.onclick = () => { pen = c; drawTools(); };
      tools.append(b);
    });
    const thick = el('button', { class: 'btn small', 'aria-pressed': String(size === 2) }, size === 2 ? 'Thick' : 'Thin');
    thick.onclick = () => { size = size === 2 ? 1 : 2; drawTools(); };
    const er = el('button', { class: 'btn small', 'aria-pressed': String(pen === 'erase') }, '🧽 Eraser');
    er.onclick = () => { pen = 'erase'; drawTools(); };
    const wipe = el('button', { class: 'btn small danger' }, 'Wipe the board');
    wipe.onclick = async () => {
      if (!(await confirmBox({ title: 'Wipe the whole board?', body: 'Everything on it is erased.', yes: 'Yes, wipe it', no: 'No' }))) return;
      ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    };
    tools.append(thick, er, wipe);
  };
  drawTools();

  const done = el('button', { class: 'btn primary' }, 'Save the board');
  done.onclick = () => {
    setWhiteboard(board.toDataURL('image/png'));
    closeModal();
    toast('The whiteboard is updated. It stays up until midnight.');
  };
  openModal(
    el('h3', {}, '📝 The whiteboard'),
    el('p', { class: 'hint' }, 'Draw with the markers, or type and click where it goes. Each square is one pixel on the board, so it looks exactly like this on the wall. It wipes itself clean at midnight.'),
    tools,
    el('div', { class: 'wb-wrap' }, board),
    el('div', { class: 'row field' }, text),
    el('div', { class: 'row' }, done),
  );
  board.style.width = `${W * ZOOM}px`;
}
