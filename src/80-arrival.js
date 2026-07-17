/* HIGHBALL — arrival. The room lights come up on a machine mid-attract;
   first visit, the apron cards present themselves once, the way an
   operator would walk you over and point. */
(() => {
  try {
    if (!H.rm.matches) document.body.classList.add('arriving');

    H.render.boot();

    document.querySelectorAll('button[disabled]').forEach(b => { b.disabled = false; });

    if (!H.rm.matches) {
      setTimeout(() => document.body.classList.remove('arriving'), 900);
    }

    /* the cards greet the first visit, once — without stealing focus on a timer */
    if (!H.store.get('visited', false)) {
      H.store.set('visited', true);
      setTimeout(() => { if (H.rules.S.mode === 'attract') H.showCards(true, false); }, 1300);
    }

    setTimeout(() => {
      H.say('A pinball table, three balls. Enter starts a game; hold Space to pull the plunger; arrow keys flip. The Cards button repeats the rules.');
    }, 1500);
  } catch (err) {
    console.error(err);
    const p = document.createElement('p');
    p.style.cssText = 'position:fixed;inset:auto 0 40px 0;text-align:center;color:#b9a988;font:15px Georgia,serif;letter-spacing:.14em;';
    p.textContent = 'The table failed to start. A pinball machine lives here — try a newer browser.';
    document.body.appendChild(p);
  }
})();
