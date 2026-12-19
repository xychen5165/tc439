// Screen 1: the wardrobe. Pick clothes like a dress-up game, then (optionally)
// touch up pixels with the pencil.
import { OPTIONS, renderPose, frontGrid, randomLook, defaultLook, normalizeLook, hasCurl, hasStyle } from '../character.js';
import { $, el, toast } from './dom.js';

let look, view = 'front', tab = 'hair', onDone;

// In the order of the sketch: hair, clothes, skin colour, pants, shoes, dress, accessories.
const TABS = [
  ['hair', 'Hair'], ['clothes', 'Clothes'], ['skin', 'Skin colour'], ['pants', 'Pants'],
  ['shoes', 'Shoes'], ['dress', 'Dress'], ['acc', 'Accessories'], ['pencil', '✏️ Pencil'],
];

function drawPreview() {
  const c = $('#w-preview');
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.drawImage(renderPose(look, view, 'down', 0), 0, 0, 18, 26, 9, 0, 162, 234);
}

function mini(l, view = 'front') {
  const c = el('canvas', { width: 18, height: 26 });
  c.getContext('2d').drawImage(renderPose(l, view, 'down', 0), 0, 0);
  return c;
}

function styleGrid(key, list, view = 'front') {
  const grid = el('div', { class: 'opt-grid' });
  list.forEach((o) => {
    const b = el('button', { class: 'opt', 'aria-pressed': String(look[key] === o.id) });
    b.append(mini({ ...look, [key]: o.id }, view), el('span', {}, o.name));
    b.onclick = () => { look[key] = o.id; refresh(); };
    grid.append(b);
  });
  return grid;
}

function swatches(key, colors) {
  const row = el('div', { class: 'swatches' });
  colors.forEach((c) => {
    const b = el('button', { class: 'swatch', style: `background:${c}`, 'aria-pressed': String(look[key] === c), title: c });
    b.onclick = () => { look[key] = c; refresh(); };
    row.append(b);
  });
  const custom = el('input', { type: 'color', value: look[key] || '#000000', title: 'Any colour' });
  custom.oninput = () => { look[key] = custom.value; refresh(false); };
  custom.onchange = () => refresh();
  row.append(custom);
  return row;
}

const sub = (t) => el('p', { class: 'sub' }, t);

function renderTab() {
  const body = $('#w-body');
  body.innerHTML = '';
  const dressNote = () => (look.dress !== 'none' ? el('p', { class: 'hint' }, 'You are wearing a dress, which covers this. Pick "No dress" on the Dress tab to show it.') : null);
  if (tab === 'hair') {
    // length first; curls for anything but bald; a style only for shoulder-length and long hair
    body.append(sub('Length'), styleGrid('hairLen', OPTIONS.hairLen));
    if (hasCurl(look)) body.append(sub('Curls'), styleGrid('hairCurl', OPTIONS.hairCurl));
    if (hasStyle(look)) body.append(sub('Style'), styleGrid('hairStyle', OPTIONS.hairStyle, 'side'));
    if (hasCurl(look)) body.append(sub('Colour'), swatches('hairColor', OPTIONS.hairColor));
  }
  if (tab === 'clothes') body.append(dressNote() || '', sub('Top'), styleGrid('outfit', OPTIONS.outfit), sub('Top colour'), swatches('outfitColor', OPTIONS.clothColor));
  if (tab === 'skin') {
    body.append(sub('Skin colour'), swatches('skin', OPTIONS.skin), sub('Eyes'), styleGrid('eyes', OPTIONS.eyes), sub('Eye colour'), swatches('eyeColor', OPTIONS.eyeColor));
    const blush = el('label', { class: 'row' }, el('input', { type: 'checkbox', ...(look.blush ? { checked: '' } : {}) }), 'Rosy cheeks');
    blush.querySelector('input').onchange = (e) => { look.blush = e.target.checked; refresh(); };
    body.append(blush);
  }
  if (tab === 'pants') body.append(dressNote() || '', sub('Style'), styleGrid('bottom', OPTIONS.bottom), sub('Colour'), swatches('pantsColor', OPTIONS.clothColor));
  if (tab === 'shoes') body.append(sub('Style'), styleGrid('shoes', OPTIONS.shoes), sub('Colour'), swatches('shoeColor', OPTIONS.shoeColor));
  if (tab === 'dress') body.append(sub('Dress (covers your top and pants)'), styleGrid('dress', OPTIONS.dress), sub('Dress colour'), swatches('dressColor', OPTIONS.clothColor));
  if (tab === 'acc') {
    body.append(
      sub('Hat'), styleGrid('hat', OPTIONS.hat), sub('Hat colour'), swatches('hatColor', OPTIONS.clothColor),
      sub('Glasses'), styleGrid('glasses', OPTIONS.glasses), sub('Frame colour'), swatches('glassesColor', OPTIONS.glassesColor),
      sub('Extra'), styleGrid('acc', OPTIONS.acc), sub('Extra colour'), swatches('accColor', OPTIONS.clothColor),
    );
  }
  if (tab === 'pencil') body.append(pencilEditor());
}

// ---- pixel pencil: paint over the front view, 16 x 24 pixels
let pen = '#e2574c';
function pencilEditor() {
  const wrap = el('div', { class: 'pencil' });
  const cv = el('canvas', { id: 'pencil-grid', width: 160, height: 240 });
  const side = el('div', {});
  const used = [...new Set(frontGrid(look).filter(Boolean))];
  const pal = el('div', { class: 'swatches' });
  const drawPal = () => {
    pal.innerHTML = '';
    [...used, '#2b2131', '#ffffff'].forEach((c) => {
      const b = el('button', { class: 'swatch', style: `background:${c}`, 'aria-pressed': String(pen === c) });
      b.onclick = () => { pen = c; drawPal(); };
      pal.append(b);
    });
    const pick = el('input', { type: 'color', value: pen === 'erase' ? '#000000' : pen });
    pick.oninput = () => { pen = pick.value; };
    const er = el('button', { class: 'btn small', 'aria-pressed': String(pen === 'erase') }, '🧽 Eraser');
    er.onclick = () => { pen = 'erase'; drawPal(); };
    pal.append(pick, er);
  };
  drawPal();
  const clear = el('button', { class: 'btn small danger' }, 'Undo all touch-ups');
  clear.onclick = () => { look.pencil = {}; refresh(); };
  side.append(
    el('p', {}, 'Click or drag to paint single pixels on top of your outfit. Touch-ups show on the front-facing poses.'),
    sub('Colour'), pal, clear,
  );
  const draw = () => {
    const ctx = cv.getContext('2d');
    const g = frontGrid(look);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 160, 240);
    g.forEach((c, i) => { if (c) { ctx.fillStyle = c; ctx.fillRect((i % 16) * 10, Math.floor(i / 16) * 10, 10, 10); } });
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    for (let x = 0; x <= 16; x++) { ctx.beginPath(); ctx.moveTo(x * 10 + 0.5, 0); ctx.lineTo(x * 10 + 0.5, 240); ctx.stroke(); }
    for (let y = 0; y <= 24; y++) { ctx.beginPath(); ctx.moveTo(0, y * 10 + 0.5); ctx.lineTo(160, y * 10 + 0.5); ctx.stroke(); }
  };
  let down = false;
  const paintAt = (e) => {
    const r = cv.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * 16), y = Math.floor(((e.clientY - r.top) / r.height) * 24);
    if (x < 0 || y < 0 || x > 15 || y > 23) return;
    look.pencil = { ...look.pencil, [`${x},${y}`]: pen };
    draw(); drawPreview();
  };
  cv.onpointerdown = (e) => { down = true; cv.setPointerCapture(e.pointerId); paintAt(e); };
  cv.onpointermove = (e) => down && paintAt(e);
  cv.onpointerup = () => { down = false; };
  draw();
  wrap.append(cv, side);
  return wrap;
}

function renderTabs() {
  const nav = $('#w-tabs');
  nav.innerHTML = '';
  TABS.forEach(([id, label]) => {
    const b = el('button', { class: 'btn small', 'aria-pressed': String(tab === id) }, label);
    b.onclick = () => { tab = id; renderTabs(); renderTab(); };
    nav.append(b);
  });
}

function refresh(full = true) {
  drawPreview();
  if (full) renderTab();
}

/**
 * lockedName: the name that came with the invite code. People can't change it, so nobody can pose as a teammate.
 * cancel: given when changing your look later (not during first-time setup): the setup steps
 * are hidden and a "Back to the office" button leaves without changing anything.
 * role: their role at TC (optional), shown on their profile card.
 */
export function openWardrobe(existing, name, done, lockedName = null, cancel = null, role = '') {
  $('#w-role').value = role || '';
  $('#w-steps').hidden = !!cancel;
  $('#w-cancel').hidden = !cancel;
  $('#w-cancel').onclick = cancel;
  look = normalizeLook(structuredClone(existing || defaultLook()));
  onDone = done;
  tab = 'hair'; view = 'front';
  $('#w-name').value = lockedName || name || '';
  $('#w-name').readOnly = !!lockedName;
  $('#w-name').title = lockedName ? 'Your name comes from your invite code.' : '';
  renderTabs();
  refresh();
  document.querySelectorAll('#screen-wardrobe [data-view]').forEach((b) => { b.onclick = () => { view = b.dataset.view; drawPreview(); }; });
  $('#w-random').onclick = () => { look = randomLook(); refresh(); };
  $('#w-hint').textContent = cancel ? 'Nothing changes until you save.' : existing ? 'Changes save when you continue.' : 'Everyone in 439 will see this character.';
  $('#w-next').textContent = cancel ? 'Save my look' : existing ? 'Next: pick your cubicle →' : 'Next: pick your cubicle →';
  $('#w-next').onclick = () => {
    const nm = $('#w-name').value.trim();
    if (!nm) { toast('Type your name first 🙂'); $('#w-name').focus(); return; }
    onDone({ look, name: nm, role: $('#w-role').value.trim().slice(0, 40) });
  };
}
