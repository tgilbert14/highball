/* HIGHBALL — the cabinet. Flippers on the arrows (or the sides of the
   screen), a plunger you actually pull, a nudge that the tilt bob judges,
   and the apron cards one chip away. */
(() => {
  const GEO = H.geo;
  const flipL = document.getElementById('flip-left');
  const flipR = document.getElementById('flip-right');
  const plunge = document.getElementById('plunge');
  const startBtn = document.getElementById('start-btn');
  const cardsBtn = document.getElementById('cards-toggle');
  const cards = document.getElementById('cards');
  const cardsClose = document.getElementById('cards-close');

  const anyGesture = () => { H.snd.arm(); H.render.wake(); };
  addEventListener('pointerdown', anyGesture, { capture: true });
  addEventListener('pointerup', anyGesture, { capture: true });
  addEventListener('keydown', anyGesture, { capture: true });

  /* ---------- flippers ---------- */
  function setFlip(ix, down) {
    const f = GEO.flippers[ix];
    if (down && !cards.hidden && cardsAuto) showCards(false, false); /* flipping means reading is over */
    if (H.rules.S.tilted) { f.pressed = false; return; }
    if (down && !f.pressed) H.rules.laneChange();
    f.pressed = down;
    H.ticker.kick();
  }
  const bindHold = (el, ix) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { } setFlip(ix, true); });
    const up = () => setFlip(ix, false);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); setFlip(ix, true); } });
    el.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') setFlip(ix, false); });
    el.addEventListener('blur', up);
  };
  bindHold(flipL, 0);
  bindHold(flipR, 1);

  /* ---------- plunger ---------- */
  /* a soft plunge falls back to the plunger — and the plunger, like the
     real one, is happy to try again */
  const ballAtPlunger = () =>
    (H.rules.S.mode === 'serve' && H.phys.ball.x > 404) ||
    (H.rules.S.mode === 'play' && H.phys.ball.active && H.phys.ball.x > 404 && H.phys.ball.y > 700);
  let pullT0 = null;
  function pullStart(e) {
    if (e) e.preventDefault();
    if (!cards.hidden) showCards(false, false); /* playing IS closing the cards */
    if (pullT0 !== null) return;
    if (H.rules.S.mode === 'attract' || H.rules.S.mode === 'over') { H.rules.start(); }
    if (!ballAtPlunger()) return;
    pullT0 = performance.now();
    plunge.classList.add('pulled');
  }
  function pullRelease() {
    if (pullT0 === null) return;
    const power = H.clamp((performance.now() - pullT0) / 1400, 0.12, 1);
    pullT0 = null;
    plunge.classList.remove('pulled');
    if (!ballAtPlunger()) return;
    H.phys.launch(power);
    H.rules.launchDone();
    H.snd.launch(power);
    H.say(power > 0.75 ? 'Full plunge — riding the orbit.' : 'Launched.');
  }
  plunge.addEventListener('pointerdown', (e) => { try { plunge.setPointerCapture(e.pointerId); } catch { } pullStart(e); });
  plunge.addEventListener('pointerup', pullRelease);
  plunge.addEventListener('pointercancel', pullRelease);
  plunge.addEventListener('lostpointercapture', pullRelease);
  plunge.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); pullStart(e); } });
  plunge.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') pullRelease(); });
  addEventListener('blur', () => { pullRelease(); setFlip(0, false); setFlip(1, false); });

  /* ---------- touch nudge: a quick flick across the glass shoves the table ---------- */
  const pf = document.getElementById('pf');
  let flick = null;
  pf.addEventListener('pointerdown', (e) => { flick = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  pf.addEventListener('pointerup', (e) => {
    if (!flick) return;
    const dt = performance.now() - flick.t;
    const dx = e.clientX - flick.x, dy = e.clientY - flick.y;
    flick = null;
    if (dt > 260 || Math.hypot(dx, dy) < 34) return;
    /* the tilt bob judges touch players too */
    if (Math.abs(dx) > Math.abs(dy)) H.phys.nudge(Math.sign(dx) * 150, -60);
    else if (dy < 0) H.phys.nudge(0, -170);
  });

  /* ---------- the cards: DOCKED beside the table, never over it ----------
     Non-modal: the machine stays playable while you read. Start a game or
     pull the plunger and the cards tuck themselves away. */
  let cardsReturnFocus = null, cardsAuto = false;
  function showCards(open, stealFocus = true) {
    cards.hidden = !open;
    cardsBtn.setAttribute('aria-expanded', String(open));
    cardsAuto = open && !stealFocus;
    if (open) {
      cardsReturnFocus = document.activeElement;
      if (stealFocus) cardsClose.focus();
      H.say('Instruction cards are open beside the table. Escape closes them; playing closes them too.');
    } else {
      if (stealFocus && cardsReturnFocus && cardsReturnFocus.focus) cardsReturnFocus.focus();
      cardsReturnFocus = null;
    }
  }
  cardsBtn.addEventListener('click', () => showCards(cards.hidden));
  cardsClose.addEventListener('click', () => showCards(false));
  H.showCards = showCards;

  /* ---------- start ---------- */
  startBtn.addEventListener('click', () => {
    if (!cards.hidden) showCards(false);
    H.rules.start();
    startBtn.blur(); /* the keyboard belongs to the game now */
  });

  /* ---------- bare keys ----------
     Game keys work no matter what has focus — clicking START must never
     kill the flippers. Only Space/Enter defer to a focused control (they
     ARE that control's activation). */
  const gameKey = (e, down) => {
    switch (e.key) {
      case 'ArrowLeft': case 'z': case 'Z': if (down && !e.repeat) setFlip(0, true); if (!down) setFlip(0, false); return true;
      case 'ArrowRight': case '/': if (down && !e.repeat) setFlip(1, true); if (!down) setFlip(1, false); return true;
      case 'a': case 'A': if (down && !e.repeat) H.phys.nudge(150, -60); return true;
      case 'd': case 'D': if (down && !e.repeat) H.phys.nudge(-150, -60); return true;
      case 'w': case 'W': if (down && !e.repeat) H.phys.nudge(0, -170); return true;
    }
    return false;
  };
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !cards.hidden) { showCards(false); return; }
    if (gameKey(e, true)) { e.preventDefault(); return; }
    const onControl = e.target instanceof HTMLElement && ['BUTTON', 'INPUT', 'TEXTAREA'].includes(e.target.tagName);
    if (onControl) return; /* Space/Enter activate the focused control */
    switch (e.key) {
      case ' ':
        if (!e.repeat) { if (!cards.hidden) showCards(false); pullStart(e); }
        e.preventDefault();
        break;
      case 'Enter':
        if (H.rules.S.mode === 'attract' || H.rules.S.mode === 'over') { if (!cards.hidden) showCards(false); H.rules.start(); }
        break;
      case 's': case 'S':
        H.say(`Score ${H.rules.S.score.toLocaleString()}, ball ${H.rules.S.ballNum} of ${H.rules.S.BALLS}, bonus ${H.rules.S.bonusUnits} units times ${H.rules.S.MULTS[H.rules.S.multIx]}.`);
        break;
    }
  });
  addEventListener('keyup', (e) => {
    if (gameKey(e, false)) return;
    if (e.key === ' ' && !(e.target instanceof HTMLElement && e.target.tagName === 'BUTTON')) pullRelease();
  });
})();
