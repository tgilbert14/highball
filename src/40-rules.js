/* HIGHBALL — the rules card, executable. A 1978 solid-state brain:
   score, bonus units × multiplier, lit lanes that move with the flippers,
   a drop bank that advances the multiplier, a spinner that stokes the
   boiler until THE EXPRESS doubles everything, ball save, tilt bob,
   and the knocker at 60,000. */
H.rules = (() => {
  const GEO = H.geo;
  const S = {
    mode: 'attract',          /* attract | serve | play | bonus | over */
    gameId: 0,
    saveArmed: true,
    score: 0,
    best: H.store.get('best', 0),
    ballNum: 0, BALLS: 3,
    bonusUnits: 0, multIx: 0, MULTS: [1, 2, 3, 5],
    litLane: 1,
    spins: 0, SPINS_FOR_EXPRESS: 18,
    expressUntil: 0,
    saveUntil: 0,
    tiltWarn: 0, tilted: false,
    replayGiven: false, extraBalls: 0,
    flash: new Map(),         /* lamp key -> until (render reads) */
    bonusAnim: null,
  };

  const now = () => performance.now();
  const express = () => now() < S.expressUntil;
  const flash = (key, ms) => S.flash.set(key, now() + (ms || 320));

  /* hidden tabs don't burn the save window or the Express */
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = now(); }
    else if (hiddenAt) {
      const gone = now() - hiddenAt;
      if (S.saveUntil > hiddenAt) S.saveUntil += gone;
      if (S.expressUntil > hiddenAt) S.expressUntil += gone;
      hiddenAt = 0;
    }
  });

  function checkReplay() {
    if (!S.replayGiven && S.score >= 60000) {
      S.replayGiven = true;
      S.extraBalls++;
      H.snd.knocker();
      flash('shootAgain', 2400);
      H.say('Replay at sixty thousand. The knocker means an extra ball.');
    }
  }

  function add(points, why) {
    if (S.tilted) return;
    S.score += express() ? points * 2 : points;
    checkReplay();
  }

  function start() {
    if (S.mode !== 'attract' && S.mode !== 'over') return;
    S.gameId++;
    S.mode = 'serve';
    S.score = 0; S.ballNum = 1;
    S.bonusUnits = 0; S.multIx = 0;
    S.spins = 0; S.expressUntil = 0;
    S.tiltWarn = 0; S.tilted = false;
    S.replayGiven = false; S.extraBalls = 0;
    S.saveArmed = true;
    S.bankCount = 0; S.doubleheader = false; S.matchNum = null;
    for (const t of GEO.targets) t.up = true;
    H.phys.serve();
    H.snd.startup();
    H.say('Ball one. Hold the plunger — or Space — and let it go.');
  }

  function launchDone() {
    if (S.mode === 'serve') {
      S.mode = 'play';
      S.skillArmed = true; /* the first switch decides the skill shot */
      /* one save per ball: a saved serve doesn't re-arm the window */
      if (S.saveArmed) { S.saveUntil = now() + 8000; S.saveArmed = false; }
    }
  }

  /* the skill shot: a soft plunge into the LIT lane is a green board */
  function judgeSkill(e) {
    if (!S.skillArmed) return;
    if (!['pop', 'sling', 'target', 'lane', 'inlane', 'outlane', 'spin'].includes(e.type)) return;
    S.skillArmed = false;
    if (e.type === 'lane' && e.i === S.litLane) {
      add(5000, 'skill');
      flash('lane' + e.i, 2200);
      H.snd.bank();
      H.say('Highball — the board is green. Five thousand.');
    }
  }

  function laneChange() {
    if (S.mode !== 'play' && S.mode !== 'serve') return;
    S.litLane = (S.litLane + 1) % 3;
  }

  function bankReset() {
    for (const t of GEO.targets) t.up = true;
  }

  function endOfBall() {
    S.expressUntil = 0;            /* the Express does not survive the drain */
    GEO.spinner.vspin = 0;         /* nor does the spinner keep earning */
    S.doubleheader = false; S.bankCount = 0;
    H.snd.quellBell();
    if (S.tilted) { S.tilted = false; S.tiltWarn = 0; nextBall(); return; }
    /* bonus countdown: units x 100 x multiplier, chimed out */
    S.mode = 'bonus';
    const mult = S.MULTS[S.multIx];
    const total = S.bonusUnits;
    const myGame = S.gameId;
    let counted = 0;
    S.bonusAnim = { left: total, mult };
    H.say(`Ball over. Bonus: ${total} units times ${mult} — ${(total * 100 * mult).toLocaleString()} points.`);
    const tick = () => {
      if (S.gameId !== myGame) return;                 /* a new game outranks an old countdown */
      if (document.hidden) { setTimeout(tick, 300); return; } /* the count waits for you */
      if (counted >= total) {
        S.bonusAnim = null;
        nextBall();
        return;
      }
      counted++;
      S.bonusAnim.left = total - counted;
      S.score += 100 * mult; /* bonus is immune to express, like the real ones */
      checkReplay();         /* crossing 60,000 on bonus still earns the knocker */
      H.snd.chime(counted % 3);
      setTimeout(tick, 130);
    };
    setTimeout(tick, 500);
  }

  function nextBall() {
    if (S.score > S.best) { S.best = S.score; H.store.set('best', S.best); }
    S.bonusUnits = Math.floor(S.bonusUnits / 2); /* half the units carry, like a kind operator */
    S.saveArmed = true;
    if (S.extraBalls > 0) {
      S.extraBalls--;
      S.mode = 'serve';
      H.phys.serve();
      flash('shootAgain', 1800);
      H.say(`Same ball, again. Score ${S.score.toLocaleString()}.`);
      return;
    }
    if (S.ballNum >= S.BALLS) {
      S.mode = 'over';
      H.snd.gameOver();
      /* the match: the glass draws a tens digit; hit it and the knocker pays */
      S.matchNum = Math.floor(Math.random() * 10) * 10;
      const matched = (Math.floor(S.score / 10) % 10) * 10 === S.matchNum;
      H.say(`Game over. Final score ${S.score.toLocaleString()}${S.score >= S.best ? ' — a new best.' : '.'} Match number ${S.matchNum}.`);
      if (matched) {
        setTimeout(() => {
          H.snd.knocker();
          flash('match', 4000);
          H.say('MATCH — a free game, on the house.');
          H.render.wake();
        }, 1300);
      }
      return;
    }
    S.ballNum++;
    S.mode = 'serve';
    H.phys.serve();
    H.say(`Ball ${['one', 'two', 'three'][S.ballNum - 1]}. Score ${S.score.toLocaleString()}.`);
  }

  /* ---------- event pump ---------- */
  let wasExpress = false;
  function update() {
    const ex = express();
    if (wasExpress && !ex) H.say('The Express has left — scoring back to normal.');
    wasExpress = ex;
    const ev = H.phys.events;
    for (const e of ev) {
      judgeSkill(e);
      switch (e.type) {
        case 'pop':
          add(100, 'pop'); S.bonusUnits++;
          flash('pop' + e.i, 180);
          H.snd.pop();
          break;
        case 'sling':
          add(10, 'sling');
          flash('sling' + e.i, 160);
          H.snd.sling();
          break;
        case 'target': {
          /* during the Doubleheader every target is a jackpot car */
          add(S.doubleheader && H.phys.liveCount() === 2 ? 2500 : 500, 'target');
          S.bonusUnits += 2;
          flash('rail' + e.id, 700);
          H.snd.target();
          if (GEO.targets.every(t => !t.up)) {
            if (S.multIx < S.MULTS.length - 1) S.multIx++;
            add(3000, 'bank');
            S.bankCount = (S.bankCount || 0) + 1;
            flash('bonus' + (S.multIx - 1), 2000);
            H.snd.bank();
            if (S.bankCount >= 2 && !S.doubleheader && S.mode === 'play' && H.phys.liveCount() === 1) {
              /* THE DOUBLEHEADER: a second locomotive is dispatched */
              S.doubleheader = true;
              if (H.phys.dispatchSecond()) {
                H.snd.horn();
                flash('express', 4000);
                H.say('THE DOUBLEHEADER — a second locomotive is on the track. Targets pay twenty-five hundred.');
              }
            } else {
              H.say(`Rail bank complete — bonus ${S.MULTS[S.multIx]} times.`);
            }
            setTimeout(bankReset, 1100);
          }
          break;
        }
        case 'lane': {
          const lit = e.i === S.litLane;
          add(lit ? 1000 : 500, 'lane'); S.bonusUnits += 2;
          flash('lane' + e.i, 500);
          H.snd.lane(lit);
          break;
        }
        case 'spin': {
          if (S.mode !== 'play' && S.mode !== 'serve') break; /* a drained ball earns nothing */
          add(50, 'spin');
          S.spins++;
          H.snd.spin();
          if (S.spins >= S.SPINS_FOR_EXPRESS && !express()) {
            S.spins = 0;
            S.expressUntil = now() + 20000;
            H.snd.expressBell();
            flash('express', 20000);
            H.say('Full head of steam — THE EXPRESS. Everything doubles for twenty seconds.');
          }
          break;
        }
        case 'inlane':
          add(500, 'inlane');
          H.snd.rollover();
          break;
        case 'outlane':
          add(1000, 'outlane');
          H.snd.rollover();
          break;
        case 'flipperHit':
          H.snd.flipperThunk();
          break;
        case 'gate':
          break;
        case 'nudge': {
          if (S.mode !== 'play') break; /* you can't tilt a machine between balls */
          S.tiltWarn++;
          if (S.tiltWarn >= 3 && !S.tilted && S.mode === 'play') {
            S.tilted = true;
            for (const f of GEO.flippers) f.pressed = false;
            H.snd.tiltBuzz();
            flash('tilt', 4000);
            H.say('Tilt. The table sulks until this ball ends.');
          } else if (!S.tilted) {
            H.snd.nudgeThud();
          }
          setTimeout(() => { S.tiltWarn = Math.max(0, S.tiltWarn - 1); }, 9000);
          break;
        }
        case 'drain': {
          if (S.mode !== 'play' && S.mode !== 'serve') break;
          if (H.phys.liveCount() > 0) {
            /* one locomotive home; the other is still running the line */
            if (S.doubleheader) { S.doubleheader = false; H.say('One locomotive home. Single track again.'); }
            H.snd.drain();
            break;
          }
          if (now() < S.saveUntil && !S.tilted) {
            H.phys.serve();
            S.mode = 'serve';
            flash('shootAgain', 1600);
            H.snd.ballSave();
            H.say('Saved — shoot again.');
          } else {
            H.snd.drain();
            endOfBall();
          }
          break;
        }
        case 'clank': {
          H.snd.clank();
          break;
        }
      }
    }
    ev.length = 0;
  }

  return { S, start, update, laneChange, launchDone, express, flash };
})();
