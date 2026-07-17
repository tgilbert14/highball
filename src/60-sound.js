/* HIGHBALL — sound. A 1978 chime box and its friends, all synthesized:
   three-tone score chimes, the flipper THUNK, the sling snap, the spinner
   ratchet, the crossing bell of THE EXPRESS, and the knocker — the most
   satisfying sound a machine ever made about giving you something free.

   THE LAW: no sound before a gesture; the chip never lies; opt-out
   remembered; hidden tabs silent. */
H.snd = (() => {
  let ctx = null, master = null;
  let enabled = H.store.get('sound', true);
  const chip = document.getElementById('sound-toggle');

  let bellBus = null;
  function build() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { ctx = null; return; }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 20; comp.ratio.value = 5;
    master = ctx.createGain();
    master.gain.value = 0.85;
    master.connect(comp).connect(ctx.destination);
    bellBus = ctx.createGain();
    bellBus.gain.value = 1;
    bellBus.connect(master);
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) {
        if (bellBus) bellBus.gain.value = 0; /* a queued bell must not ghost-ring on return */
        ctx.suspend();
      }
      else if (enabled) ctx.resume().then(() => { setTimeout(() => { if (bellBus) bellBus.gain.value = 1; }, 400); reflect(); }).catch(reflect);
    });
    ctx.onstatechange = reflect;
  }
  function reflect() {
    const on = !!(ctx && ctx.state === 'running' && enabled);
    if (chip) chip.setAttribute('aria-pressed', String(on));
  }
  function arm() {
    if (!enabled) return;
    build();
    if (!ctx) return; /* a browser with no AudioContext plays a silent table */
    if (ctx.state !== 'running') ctx.resume().then(reflect).catch(reflect);
    else reflect();
  }
  function toggle() {
    enabled = !enabled;
    H.store.set('sound', enabled);
    if (enabled) { build(); if (ctx) ctx.resume().then(reflect).catch(reflect); H.say('Sound on.'); }
    else { if (ctx) ctx.suspend(); reflect(); H.say('Sound off.'); }
  }
  if (chip) chip.addEventListener('click', toggle);
  /* pending-resume counts: sounds scheduled at the frozen clock play the
     instant the context starts — the first-gesture chime must not be eaten */
  const ok = () => ctx && enabled && !document.hidden && ctx.state !== 'closed';
  const now = () => ctx.currentTime;

  /* one struck chime bar: square-ish partial + fifth, fast decay */
  function bar(f0, when, vel = 1, decay = 0.6, bus) {
    for (const [ratio, amp] of [[1, 1], [2.76, .28], [5.4, .1]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = f0 * ratio;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(0.22 * amp * vel, when + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, when + decay / Math.sqrt(ratio));
      o.connect(g).connect(bus || master);
      o.start(when); o.stop(when + decay + 0.1);
    }
  }
  function thump(f0, when, vel = 1, len = 0.08) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, when);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, f0 * 0.4), when + len);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.3 * vel, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, when + len + 0.03);
    o.connect(g).connect(master);
    o.start(when); o.stop(when + len + 0.1);
  }
  function snap(when, vel = 1) {
    const len = ctx.sampleRate * 0.03;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const n = ctx.createBufferSource(); n.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 1.2;
    const g = ctx.createGain(); g.gain.value = 0.22 * vel;
    n.connect(bp).connect(g).connect(master);
    n.start(when);
  }

  const CHIMES = [523.25, 659.25, 783.99]; /* C5 E5 G5 — the classic box */

  return {
    arm, toggle, reflect,
    get enabled() { return enabled; },
    chime(i) { if (ok()) bar(CHIMES[i % 3], now(), 0.9); },
    pop() { if (ok()) { thump(210, now(), 1, 0.05); bar(CHIMES[2], now() + 0.01, 0.7, 0.4); } },
    sling() { if (ok()) snap(now(), 1); },
    target() { if (ok()) { snap(now(), 0.7); bar(CHIMES[1], now() + 0.01, 0.8, 0.45); } },
    bank() { if (ok()) { bar(CHIMES[0], now(), 1); bar(CHIMES[1], now() + 0.12, 1); bar(CHIMES[2], now() + 0.24, 1, 0.9); } },
    lane(lit) { if (ok()) bar(lit ? CHIMES[2] : CHIMES[0], now(), lit ? 1 : 0.6, 0.5); },
    spin() { if (ok()) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = 2300 + Math.random() * 300; g.gain.setValueAtTime(0.05, now()); g.gain.exponentialRampToValueAtTime(0.0001, now() + 0.03); o.connect(g).connect(master); o.start(); o.stop(now() + 0.04); } },
    rollover() { if (ok()) bar(CHIMES[1], now(), 0.55, 0.35); },
    flipperThunk() { if (ok()) thump(140, now(), 0.9, 0.05); },
    nudgeThud() { if (ok()) thump(90, now(), 0.7, 0.09); },
    tiltBuzz() {
      if (!ok()) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = 68;
      g.gain.setValueAtTime(0.16, now());
      g.gain.setValueAtTime(0.16, now() + 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, now() + 0.85);
      o.connect(g).connect(master);
      o.start(); o.stop(now() + 0.9);
    },
    drain() { if (ok()) { thump(120, now(), 1, 0.14); thump(70, now() + 0.1, 0.9, 0.2); } },
    ballSave() { if (ok()) { bar(CHIMES[0], now(), .8); bar(CHIMES[2], now() + 0.1, .9, .6); } },
    launch(power) { if (ok()) { snap(now(), 0.6 + power * 0.5); thump(180 + power * 120, now(), 0.8, 0.07); } },
    knocker() {
      if (!ok()) return;
      const when = now();
      thump(420, when, 1.3, 0.02);
      snap(when, 1.6);
      thump(180, when + 0.01, 1.2, 0.05);
    },
    /* two steel balls meeting: a bright dry knock */
    clank() {
      if (!ok()) return;
      const when = now();
      thump(900, when, 0.5, 0.015);
      snap(when, 0.5);
    },
    /* the locomotive horn: a dissonant cluster, like the real ones —
       it announces THE DOUBLEHEADER */
    horn() {
      if (!ok()) return;
      const when = now();
      for (const f of [311.1, 370, 466.2]) {          /* Eb F# Bb */
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f, when);
        o.frequency.setValueAtTime(f, when + 1.0);
        o.frequency.exponentialRampToValueAtTime(f * 0.94, when + 1.35);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 1400; lp.Q.value = 0.6;
        g.gain.setValueAtTime(0.0001, when);
        g.gain.exponentialRampToValueAtTime(0.085, when + 0.06);
        g.gain.setValueAtTime(0.085, when + 1.05);
        g.gain.exponentialRampToValueAtTime(0.0001, when + 1.4);
        o.connect(lp).connect(g).connect(master);
        o.start(when); o.stop(when + 1.45);
      }
    },
    startup() { if (ok()) { bar(CHIMES[0], now(), .9); bar(CHIMES[2], now() + 0.16, .9, .7); } },
    gameOver() { if (ok()) { bar(CHIMES[2], now(), .9); bar(CHIMES[1], now() + 0.18, .9); bar(CHIMES[0], now() + 0.36, 1, 1.1); } },
    /* the crossing bell: two-tone, rings through the whole EXPRESS —
       and can be silenced the moment the game state outranks it */
    expressBell() {
      if (!ok()) return;
      bellBus.gain.cancelScheduledValues(now());
      bellBus.gain.setValueAtTime(1, now());
      let t = now();
      for (let i = 0; i < 14; i++) {
        bar(i % 2 ? 880 : 698.5, t, 0.75, 0.5, bellBus);
        t += 0.27;
      }
    },
    quellBell() {
      if (!ctx || !bellBus) return;
      bellBus.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      setTimeout(() => { if (bellBus) bellBus.gain.setValueAtTime(1, ctx.currentTime); }, 900);
    },
  };
})();
