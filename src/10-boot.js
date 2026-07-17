'use strict';
/* HIGHBALL — boot. One namespace, one rAF ticker, storage with a seatbelt. */
const H = {};

H.store = {
  get(k, d) { try { const v = localStorage.getItem('hb-' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('hb-' + k, JSON.stringify(v)); } catch { } },
};

H.rm = matchMedia('(prefers-reduced-motion: reduce)');
H.DPR = () => Math.min(devicePixelRatio || 1, 2);

H.ticker = (() => {
  const tasks = new Set();
  let rafId = null, last = 0;
  function frame(now) {
    rafId = null;
    const dt = Math.min(50, now - last) || 16; last = now;
    for (const t of tasks) { if (t(dt, now) === false) tasks.delete(t); }
    if (tasks.size && !document.hidden) rafId = requestAnimationFrame(frame);
  }
  function kick() { if (rafId === null && tasks.size && !document.hidden) { last = performance.now(); rafId = requestAnimationFrame(frame); } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
  return { add(t) { tasks.add(t); kick(); return () => tasks.delete(t); }, kick };
})();

H.TAU = Math.PI * 2;
H.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
H.lerp = (a, b, t) => a + (b - a) * t;
H.mulberry = (seed) => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

H.say = (msg) => { const el = document.getElementById('sr-status'); if (el) el.textContent = msg; };
