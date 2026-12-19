// The coffee mini game: click the coffee counter, pick a drink (americano, espresso or latte),
// then make it step by step, against the clock. A whole drink takes about 10 seconds.
// While you're making it your character stands at the machine.
//
// What makes it a challenge:
//  - every judged step has a small green zone, in a different place each time
//  - the meters speed up as they fill, so you have to judge it, not count
//  - tamping is a needle swinging back and forth: press when it's in the green
//  - a 12-second clock: finish late and you lose a star
//  - 3 stars only if every judged step is in the green
import { el, openModal, closeModal, toast, $ } from './dom.js';

// How long things take (seconds). Change these to make the game longer, shorter, easier or harder.
const T = {
  limit: 12, // the clock: finish within this or lose a star
  grind: 1.8, // holding to grind, empty to full (let go in the green: the right grind size)
  tamps: 2, // good presses needed to tamp
  swing: 1.2, // the tamping needle, one sweep across
  shot: 2.6, // the shot meter, empty to full (stop it in the green)
  water: 1.8, // holding to pour hot water, empty to full
  milk: 2.2, // holding to steam the milk, 20°C to 80°C
  pour: 0.8, // pouring the milk
  pause: 0.45, // the little pause after each step to read how you did
};
const ZONE = 0.1; // how wide the green zones are (out of the whole meter)
const NEAR = 0.04; // how far outside the green still counts as "close"
const TAMP_ZONE = 0.16; // the tamping green zone (wider: the needle never stops, so it's harder to hit)
const TAMP_GRACE = 0.02; // a sliver either side of the tamping green still counts (your eye lags the needle a little)

const DRINKS = {
  espresso: { name: 'Espresso', icon: '☕', blurb: 'A short, strong shot.', steps: ['grind', 'tamp', 'shot', 'serve'] },
  americano: { name: 'Americano', icon: '🫖', blurb: 'A shot topped up with hot water.', steps: ['grind', 'tamp', 'shot', 'water'] },
  latte: { name: 'Latte', icon: '🥛', blurb: 'A shot with lots of steamed milk.', steps: ['grind', 'tamp', 'shot', 'milk', 'pour'] },
};

let finish = () => {}; // set while a game is open: ends it (made = whether a drink got made)

/** A green zone ZONE wide, starting somewhere between lo and hi. */
const randomZone = (lo, hi) => { const a = lo + Math.random() * (hi - lo); return [a, a + ZONE]; };
/** Meters speed up as they fill: how much f grows in dt seconds, for a meter that takes about `secs` to fill. */
const speedUp = (f, dt, secs) => (dt / secs) * (0.5 + 1.5 * Math.max(0, f)) * 1.08;

/**
 * Open the coffee machine. p: you (your character goes to the machine while you make it).
 * saved(): called after p changes, so the game saves and the room updates.
 */
export function openCoffee(p, saved, opts = {}) { // opts.cup(): a cup was made; opts.more(): may they make another?
  finish();
  p.brewing = { until: Date.now() + 3 * 60 * 1000 };
  saved();
  const root = el('div', { class: 'coffee' });
  let alive = true, raf = 0, clock = 0;
  const watch = setInterval(() => { if ($('#modal').hidden || !document.body.contains(root)) finish(false); }, 300);
  finish = (made = false) => {
    if (!alive) return;
    alive = false;
    cancelAnimationFrame(raf);
    clearInterval(watch);
    clearInterval(clock);
    p.brewing = { until: Date.now() + (made ? 2500 : 0) }; // (a moment holding the cup, then back to it)
    saved();
    finish = () => {};
  };

  // ---- 1. pick a drink
  const pick = () => {
    root.innerHTML = '';
    root.append(
      el('p', { class: 'hint' }, 'What are you making?'),
      el('div', { class: 'coffee-menu' }, ...Object.entries(DRINKS).map(([id, d]) => {
        const b = el('button', { class: 'status-opt' }, el('span', { class: 'ico' }, d.icon), el('span', {}, d.name), el('small', {}, d.blurb));
        b.onclick = () => make(id);
        return b;
      })),
    );
  };

  // ---- 2. make it, one step at a time, against the clock
  const make = (drinkId) => {
    const d = DRINKS[drinkId];
    const cup = { crema: 0, shot: 0, water: 0, milk: 0, foam: 0 }; // heights in the cup, out of 100
    let score = 0, outOf = 0, perfect = true, i = 0;
    const cupEl = el('div', { class: 'cup' });
    const drawCup = () => {
      cupEl.innerHTML = '';
      const layer = (h, cls) => (h > 0 ? el('div', { class: 'layer ' + cls, style: `height:${h}%` }) : null);
      cupEl.append(el('div', { class: 'fill' }, layer(cup.foam, 'foam'), layer(cup.milk, 'milk'), layer(cup.water, 'water'), layer(cup.crema, 'crema'), layer(cup.shot, 'shot')));
    };
    const stepBox = el('div', { class: 'coffee-step' });
    const progress = el('div', { class: 'coffee-progress' });
    const timer = el('div', { class: 'coffee-timer' }, el('div', { class: 'coffee-timer-fill' }));
    root.innerHTML = '';
    root.append(el('h4', {}, `${d.icon} Making a ${d.name.toLowerCase()}`), timer, progress, el('div', { class: 'coffee-bench' }, cupEl, stepBox));
    drawCup();

    // the clock starts now
    const t0 = Date.now();
    const elapsed = () => (Date.now() - t0) / 1000;
    let stepLabel = '';
    const tickClock = () => {
      const left = T.limit - elapsed();
      timer.firstChild.style.width = `${Math.max(0, left / T.limit) * 100}%`;
      timer.classList.toggle('late', left < 3);
      progress.textContent = `${stepLabel} · ${left > 0 ? `${left.toFixed(1)} s left` : `${(-left).toFixed(1)} s over!`}`;
    };
    clock = setInterval(tickClock, 100);

    const next = () => {
      if (!alive) return;
      if (i >= d.steps.length) { done(); return; }
      stepLabel = `Step ${i + 1} of ${d.steps.length}`;
      tickClock();
      STEPS[d.steps[i++]]();
    };
    const meter = (cls = '') => {
      const bar = el('div', { class: 'meter-fill' });
      const box = el('div', { class: 'meter ' + cls }, bar);
      return { box, set: (f) => { bar.style.width = `${Math.max(0, Math.min(1, f)) * 100}%`; }, zone: ([a, b]) => box.append(el('div', { class: 'meter-zone', style: `left:${a * 100}%;width:${(b - a) * 100}%` })) };
    };
    const show = (title, hint, ...rest) => { stepBox.innerHTML = ''; stepBox.append(el('b', {}, title), el('p', { class: 'hint' }, hint), ...rest); };
    // a button you hold down: f(dt) runs every frame while it's held
    const holdButton = (label, f, onRelease) => {
      const b = el('button', { class: 'btn primary hold' }, label);
      let held = false, last = 0;
      const loop = (t) => { if (!held || !alive) return; f((t - last) / 1000); last = t; raf = requestAnimationFrame(loop); };
      b.onpointerdown = (e) => { e.preventDefault(); held = true; last = performance.now(); raf = requestAnimationFrame(loop); };
      const up = () => { if (!held) return; held = false; cancelAnimationFrame(raf); onRelease && onRelease(); };
      b.onpointerup = up; b.onpointerleave = up;
      return b;
    };
    // something that runs by itself for ms, then calls back
    const auto = (ms, f, then) => {
      const s = performance.now();
      const loop = (t) => { if (!alive) return; const k = Math.min(1, (t - s) / ms); f(k); if (k < 1) raf = requestAnimationFrame(loop); else then(); };
      raf = requestAnimationFrame(loop);
    };
    // a judged moment: in the green = 2 points, close = 1, otherwise 0
    const grade = (pos, [a, b], short = 'A bit short.', over = 'A bit too much.') => {
      outOf += 2;
      const ok = pos >= a && pos <= b, near = pos >= a - NEAR && pos <= b + NEAR;
      score += ok ? 2 : near ? 1 : 0;
      if (!ok) perfect = false;
      return ok ? '✅ Perfect!' : near ? '👌 Close.' : `❌ ${pos < a ? short : over}`;
    };
    // hold, speeding up as it fills; let go in the green. a quick tap doesn't count.
    const holdToZone = (title, hint, label, secs, zone, { cls = '', onFill = () => {}, readout = null, short, over } = {}) => {
      const m = meter(cls);
      m.zone(zone);
      let f = 0;
      const b = holdButton(label, (dt) => { f = Math.min(1.05, f + speedUp(f, dt, secs)); m.set(f); onFill(f); },
        () => { if (f < 0.08) return; b.disabled = true; show(title, `${readout ? readout(f) + ' ' : ''}${grade(f, zone, short, over)}`); setTimeout(next, T.pause * 1000); });
      show(title, hint, m.box, ...(readout ? [el('span', { class: 'temp' })] : []), b);
      if (readout) { const r = stepBox.querySelector('.temp'); const set = onFill; onFill = (v) => { set(v); r.textContent = readout(v); }; r.textContent = readout(0); }
    };

    const STEPS = {
      grind() { // hold to grind; let go in the green for the right grind size
        holdToZone('Grind the beans', 'Hold to grind, and let go in the green: too short is coarse, too long is powder.', '⚙️ Hold to grind',
          T.grind, randomZone(0.55, 0.85), { short: 'Too coarse.', over: 'Ground to dust.' });
      },
      tamp() { // a needle swings back and forth: press when it's in the green, T.tamps times
        const m = meter('needle');
        const z0 = 0.2 + Math.random() * 0.5;
        const zone = [z0, z0 + TAMP_ZONE];
        m.zone(zone);
        const needle = el('div', { class: 'meter-needle' });
        m.box.append(needle);
        let n = 0, pos = 0, dir = 1, last = performance.now(), going = true, missed = false;
        const dots = el('div', { class: 'tamp-dots' }, ...Array.from({ length: T.tamps }, () => el('span', {}, '○')));
        const loop = (t) => {
          if (!going || !alive) return;
          pos += dir * ((t - last) / 1000) / T.swing; last = t;
          if (pos > 1) { pos = 2 - pos; dir = -1; } if (pos < 0) { pos = -pos; dir = 1; }
          needle.style.left = `${pos * 100}%`;
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
        const b = el('button', { class: 'btn primary' }, '👊 Tamp');
        const note = el('p', { class: 'hint' }, `Press when the needle is in the green: ${T.tamps} good presses.`);
        // judged the moment you press down (not on release, when the needle has already moved on)
        b.onpointerdown = (e) => {
          e.preventDefault();
          if (b.disabled) return;
          const ok = pos >= zone[0] - TAMP_GRACE && pos <= zone[1] + TAMP_GRACE;
          if (!ok) { perfect = false; missed = true; note.textContent = '❌ Uneven! Try again.'; b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 250); return; } // a miss costs time
          dots.children[n].textContent = '●'; n++;
          note.textContent = '✅ Good press.';
          if (n >= T.tamps) { going = false; cancelAnimationFrame(raf); b.disabled = true; outOf += 2; score += missed ? 1 : 2; setTimeout(next, T.pause * 1000); }
        };
        b.onclick = (e) => { if (e.detail === 0) b.onpointerdown(e); }; // (the keyboard: Space or Enter on the button)
        stepBox.innerHTML = '';
        stepBox.append(el('b', {}, 'Tamp it down'), note, m.box, dots, b);
      },
      shot() { // starts on a click and speeds up as it pours; stop it in the green
        const m = meter();
        const zone = randomZone(0.5, 0.85);
        m.zone(zone);
        const b = el('button', { class: 'btn primary' }, '▶️ Start the shot');
        let pos = 0, running = false, last = 0;
        const loop = (t) => {
          if (!running || !alive) return;
          pos = Math.min(1, pos + speedUp(pos, (t - last) / 1000, T.shot)); last = t;
          m.set(pos); cup.shot = pos * 22; cup.crema = pos * 4; drawCup();
          if (pos >= 1) { stop(); return; }
          raf = requestAnimationFrame(loop);
        };
        const stop = () => {
          running = false; b.disabled = true; cancelAnimationFrame(raf);
          show('Pull the shot', grade(pos, zone, 'Under-extracted: sour.', 'Over-extracted: bitter.'));
          setTimeout(next, T.pause * 1000);
        };
        b.onclick = () => {
          if (running) { stop(); return; }
          running = true; b.textContent = '⏹️ Stop!'; last = performance.now(); raf = requestAnimationFrame(loop);
        };
        show('Pull the shot', 'Start it, then stop it in the green. It speeds up as it pours!', m.box, b);
      },
      serve() { // one click
        const go = el('button', { class: 'btn primary' }, '🍪 Add a little biscuit and serve');
        go.onclick = () => { go.disabled = true; setTimeout(next, 200); };
        show('Serve it', 'An espresso is best right away.', go);
      },
      water() { // hold to pour; let go in the green
        holdToZone('Top it up', 'Hold to pour, and let go in the green.', '🫗 Hold to pour hot water', T.water, randomZone(0.6, 0.85),
          { onFill: (f) => { cup.water = Math.min(1, f) * 62; drawCup(); }, short: 'Too strong.', over: 'Watered down.' });
      },
      milk() { // hold to steam: 20°C up to 80°C; let go in the green
        holdToZone('Steam the milk', 'Hold to steam it, and let go in the green.', '💨 Hold to steam the milk', T.milk, randomZone(0.55, 0.8),
          { cls: 'hot', readout: (f) => `${Math.round(20 + Math.min(1, f) * 60)}°C.`, short: 'Too cold.', over: 'Scalded!' });
      },
      pour() { // T.pour seconds
        const go = el('button', { class: 'btn primary' }, '🤍 Pour the milk');
        go.onclick = () => { go.disabled = true; auto(T.pour * 1000, (k) => { cup.milk = k * 50; cup.foam = k * 10; drawCup(); }, next); };
        show('Pour', 'Pour the milk in, with a little heart on top.', go);
      },
    };

    const done = () => {
      clearInterval(clock);
      const time = elapsed();
      const late = time > T.limit;
      // 3 stars only if every judged step was in the green; finishing late loses one
      let stars = perfect ? 3 : score / outOf >= 0.6 ? 2 : 1;
      if (late) stars = Math.max(1, stars - 1);
      p.coffees = (p.coffees || 0) + 1;
      if (!p.bestCoffee || time < p.bestCoffee) p.bestCoffee = Math.round(time * 10) / 10;
      if (opts.cup) opts.cup();
      finish(true);
      // (people waiting for the machine: after your cups it's their turn, so no "make another")
      const more = !opts.more || opts.more();
      const again = more ? el('button', { class: 'btn' }, '☕ Make another') : el('span', { class: 'hint' }, "That's your cups: the next in the queue gets the machine.");
      if (more) again.onclick = () => openCoffee(p, saved, opts);
      const ok = el('button', { class: 'btn primary' }, 'Enjoy it');
      ok.onclick = closeModal;
      stepBox.innerHTML = '';
      progress.textContent = '';
      stepBox.append(el('b', {}, `${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)} ${['', 'Drinkable.', 'A good cup!', 'Barista level!'][stars]}`),
        el('p', { class: 'hint' }, `${time.toFixed(1)} s${late ? ` (over the ${T.limit} s limit: −1 star)` : ''} · your best: ${p.bestCoffee} s · your ${ordinal(p.coffees)} coffee from the office machine.`),
        el('div', { class: 'row' }, again, ok));
      toast(`${d.icon} You made a ${d.name.toLowerCase()}! ${'⭐'.repeat(stars)}`);
    };
    next();
  };

  pick();
  openModal(el('h3', {}, '☕ The coffee machine'), root);
}

const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th'}`;
