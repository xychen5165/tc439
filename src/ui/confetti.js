// Confetti over the whole page: for the first one into the office each day.
// confetti() bursts it from the top; it falls, flutters, and is gone in about 3.5 seconds.

const COLORS = ['#f2cf4a', '#e2574c', '#4f86d9', '#6dbb5c', '#ec8fb8', '#ffffff', '#c46a46'];
const DURATION = 3500; // ms

export function confetti(count = 160) {
  const c = document.createElement('canvas');
  c.className = 'confetti';
  const dpr = window.devicePixelRatio || 1;
  const W = window.innerWidth, H = window.innerHeight;
  c.width = W * dpr; c.height = H * dpr;
  document.body.append(c);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  // pieces start in two bursts from the top corners, plus a shower across the top
  const pieces = Array.from({ length: count }, (_, i) => {
    const side = i % 3; // 0: left burst, 1: right burst, 2: shower
    return {
      x: side === 0 ? W * 0.1 : side === 1 ? W * 0.9 : Math.random() * W,
      y: side === 2 ? -20 - Math.random() * H * 0.3 : H * 0.15,
      vx: side === 0 ? 3 + Math.random() * 7 : side === 1 ? -3 - Math.random() * 7 : (Math.random() - 0.5) * 2,
      vy: side === 2 ? Math.random() * 2 : -6 - Math.random() * 7,
      w: 5 + Math.random() * 6, h: 3 + Math.random() * 4,
      spin: Math.random() * Math.PI, vs: (Math.random() - 0.5) * 0.3,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    };
  });
  const t0 = performance.now();
  const frame = (t) => {
    const k = (t - t0) / DURATION;
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = k > 0.75 ? Math.max(0, (1 - k) / 0.25) : 1; // fade out at the end
    for (const p of pieces) {
      p.vy += 0.25; p.vx *= 0.99; p.vy = Math.min(p.vy, 5); // gravity, air
      p.x += p.vx + Math.sin(t / 300 + p.spin) * 0.6; p.y += p.vy; p.spin += p.vs;
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.spin);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.spin * 2)), p.w, p.h * Math.abs(Math.cos(p.spin * 2)) + 1); // the flutter
      ctx.restore();
    }
    if (k < 1) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
}
