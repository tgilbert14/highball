/* HIGHBALL — render. The art is baked once; every frame only moves what
   moves: lamps, flippers, targets, spinner, ball, and the amber arithmetic
   in the backglass. */
H.render = (() => {
  const GEO = H.geo;
  const cv = document.getElementById('pf');
  const cx = cv.getContext('2d');
  let s = 1, pfSprite = null, bbSprite = null;

  function resize() {
    const r = cv.getBoundingClientRect();
    if (!r.width) return;
    const px = H.DPR();
    cv.width = Math.round(r.width * px);
    cv.height = Math.round(r.height * px);
    s = cv.width / GEO.W;
    pfSprite = document.createElement('canvas');
    pfSprite.width = cv.width; pfSprite.height = Math.round(GEO.PH * s);
    GEO.bakePlayfield(pfSprite.getContext('2d'), s);
    bbSprite = document.createElement('canvas');
    bbSprite.width = cv.width; bbSprite.height = Math.round(GEO.BB * s);
    GEO.bakeBackbox(bbSprite.getContext('2d'), s);
    H.ticker.kick();
  }
  addEventListener('resize', () => { clearTimeout(H._rzT); H._rzT = setTimeout(resize, 120); });

  /* ---------- lamps ---------- */
  function lamp(x, y, r, on, hot) {
    if (!on) {
      /* an unlit insert is still a lens in the wood */
      cx.fillStyle = 'rgba(38,34,28,.18)';
      cx.beginPath(); cx.arc(x, y, r * .85, 0, H.TAU); cx.fill();
      return;
    }
    const g = cx.createRadialGradient(x, y, 0, x, y, r * 3);
    g.addColorStop(0, hot ? 'rgba(255,233,184,1)' : 'rgba(255,184,77,.95)');
    g.addColorStop(.4, 'rgba(255,184,77,.5)');
    g.addColorStop(1, 'rgba(255,184,77,0)');
    cx.fillStyle = g;
    cx.beginPath(); cx.arc(x, y, r * 3, 0, H.TAU); cx.fill();
    cx.fillStyle = hot ? '#fff6e0' : '#ffdf9e';
    cx.beginPath(); cx.arc(x, y, r, 0, H.TAU); cx.fill();
    cx.strokeStyle = 'rgba(141,42,34,.5)'; cx.lineWidth = 1.2;
    cx.stroke();
  }

  /* ---------- seven-segment glass ---------- */
  const SEG = { 0: [1, 1, 1, 1, 1, 1, 0], 1: [0, 1, 1, 0, 0, 0, 0], 2: [1, 1, 0, 1, 1, 0, 1], 3: [1, 1, 1, 1, 0, 0, 1], 4: [0, 1, 1, 0, 0, 1, 1], 5: [1, 0, 1, 1, 0, 1, 1], 6: [1, 0, 1, 1, 1, 1, 1], 7: [1, 1, 1, 0, 0, 0, 0], 8: [1, 1, 1, 1, 1, 1, 1], 9: [1, 1, 1, 1, 0, 1, 1] };
  function digit(x, y, w, h, d) {
    const t = Math.max(2, w * 0.16);
    const L = [
      [x, y, w, t], [x + w - t, y, t, h / 2], [x + w - t, y + h / 2, t, h / 2],
      [x, y + h - t, w, t], [x, y + h / 2, t, h / 2], [x, y, t, h / 2],
      [x, y + h / 2 - t / 2, w, t],
    ];
    const on = SEG[d] || [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 7; i++) {
      cx.fillStyle = on[i] ? '#ffb02e' : 'rgba(74,44,16,.5)';
      cx.fillRect(L[i][0], L[i][1], L[i][2], L[i][3]);
    }
  }
  function glassNumber(n, cxr, cyr, dw, dh, count) {
    const str = String(Math.min(n, 10 ** count - 1)).padStart(count, '0');
    const gap = dw * 0.45;
    const total = count * dw + (count - 1) * gap;
    for (let i = 0; i < count; i++) {
      digit(cxr - total / 2 + i * (dw + gap), cyr - dh / 2, dw, dh, +str[i]);
    }
  }

  /* ---------- dynamic playfield pieces ---------- */
  function drawFlipper(f) {
    const c = Math.cos(f.a), sn = Math.sin(f.a);
    const tx = f.pivot[0] + c * f.len, ty = f.pivot[1] + sn * f.len;
    cx.lineCap = 'round';
    cx.strokeStyle = '#26221c';
    cx.lineWidth = f.r * 2;
    cx.beginPath(); cx.moveTo(f.pivot[0], f.pivot[1]); cx.lineTo(tx, ty); cx.stroke();
    cx.strokeStyle = '#b8352c';
    cx.lineWidth = f.r * 2 - 5;
    cx.beginPath(); cx.moveTo(f.pivot[0], f.pivot[1]); cx.lineTo(tx, ty); cx.stroke();
    cx.fillStyle = '#d8b25a';
    cx.beginPath(); cx.arc(f.pivot[0], f.pivot[1], 6, 0, H.TAU); cx.fill();
  }

  function draw(t) {
    if (!cv.width || !pfSprite) { resize(); if (!pfSprite) return; }
    const S = H.rules.S;
    const rm = H.rm.matches;
    cx.clearRect(0, 0, cv.width, cv.height);

    /* backglass */
    cx.drawImage(bbSprite, 0, 0);
    {
      cx.save();
      cx.scale(s, s);
      const showBest = S.mode === 'attract' && Math.floor(t / 2600) % 2 === 0;
      glassNumber(showBest ? S.best : S.score, 226, 111, 30, 40, 6);
      glassNumber(S.mode === 'attract' || S.mode === 'over' ? 0 : S.ballNum, 126, 150, 9, 14, 1);
      glassNumber(Math.min(Math.floor(S.best / 1000), 999), 326, 150, 9, 14, 3);
      /* status lamps in the glass */
      cx.font = 'small-caps 700 13px Georgia, serif';
      cx.textAlign = 'center';
      const gover = S.mode === 'over' || S.mode === 'attract';
      cx.fillStyle = gover ? '#ffb84d' : 'rgba(255,184,77,.16)';
      cx.fillText('GAME OVER', 226, 156);
      if (S.flash.get('tilt') > t || S.tilted) {
        cx.fillStyle = '#e05545';
        cx.fillText('TILT', 226, 84);
      }
      cx.restore();
    }

    /* playfield */
    cx.drawImage(pfSprite, 0, Math.round(GEO.BB * s));
    cx.save();
    cx.translate(0, Math.round(GEO.BB * s));
    cx.scale(s, s);

    const F = (k) => (S.flash.get(k) || 0) > t;
    const chase = S.mode === 'attract' && !rm ? Math.floor(t / 210) % 9 : -1;

    /* inserts */
    const ins = GEO.inserts;
    ins.lanes.forEach((p, i) => lamp(p.x, p.y, p.r, i === S.litLane || F('lane' + i) || chase === i, F('lane' + i)));
    ins.bonus.forEach((p, i) => lamp(p.x, p.y, p.r, (S.multIx > i) || F('bonus' + i) || chase === i + 3, F('bonus' + i)));
    {
      const ex = H.rules.express();
      const strobe = ex && !rm ? Math.floor(t / 140) % 2 === 0 : ex;
      lamp(ins.express.x, ins.express.y, ins.express.r, strobe || F('express') && rm || chase === 6, true);
    }
    lamp(ins.shootAgain.x, ins.shootAgain.y, ins.shootAgain.r,
      (S.mode === 'play' && performance.now() < S.saveUntil) || F('shootAgain') || chase === 7, F('shootAgain'));
    ins.rail.forEach((p, i) => lamp(p.x, p.y, p.r, !GEO.targets[i].up || F('rail' + i) || chase === 8, F('rail' + i)));
    GEO.pops.forEach((p, i) => { if (F('pop' + i)) lamp(p.x, p.y, 16, true, true); });
    GEO.slings.forEach((sl, i) => { if (F('sling' + i)) lamp(sl.cx, sl.cy, 12, true, true); });

    /* pop bumper caps (over the glow) */
    for (const p of GEO.pops) {
      cx.fillStyle = '#e9ddc4';
      cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, H.TAU); cx.fill();
      cx.lineWidth = 5; cx.strokeStyle = '#b8352c';
      cx.stroke();
      cx.lineWidth = 2; cx.strokeStyle = '#8d2a22';
      cx.beginPath(); cx.arc(p.x, p.y, p.r - 8, 0, H.TAU); cx.stroke();
      cx.fillStyle = '#8d2a22';
      cx.beginPath(); cx.arc(p.x, p.y, 4.5, 0, H.TAU); cx.fill();
    }

    /* drop targets */
    for (const tg of GEO.targets) {
      const y0 = tg.seg.y1, y1 = tg.seg.y2;
      if (tg.up) {
        cx.fillStyle = '#b8352c';
        cx.fillRect(378, y0, 9, y1 - y0);
        cx.fillStyle = '#e9ddc4';
        cx.fillRect(378, y0 + 3, 3, y1 - y0 - 6);
      } else {
        cx.fillStyle = 'rgba(38,34,28,.55)';
        cx.fillRect(380, y0 + 2, 6, y1 - y0 - 4);
      }
    }

    /* the spinner: a plate tumbling on a horizontal axle */
    {
      const sp = GEO.spinner;
      const h = Math.abs(Math.cos(sp.spin)) * 22 + 3;
      cx.strokeStyle = '#8a8f96';
      cx.lineWidth = 2;
      cx.beginPath(); cx.moveTo(sp.x - sp.halfW, sp.y); cx.lineTo(sp.x + sp.halfW, sp.y); cx.stroke();
      const g = cx.createLinearGradient(0, sp.y - h / 2, 0, sp.y + h / 2);
      g.addColorStop(0, '#e8c98f'); g.addColorStop(.5, '#d8b25a'); g.addColorStop(1, '#8a6a2c');
      cx.fillStyle = g;
      cx.fillRect(sp.x - 13, sp.y - h / 2, 26, h);
      cx.strokeStyle = '#4a3222'; cx.lineWidth = 1.4;
      cx.strokeRect(sp.x - 13, sp.y - h / 2, 26, h);
    }

    /* flippers */
    for (const f of GEO.flippers) drawFlipper(f);

    /* the ball */
    const b = H.phys.ball;
    if (b.active || S.mode === 'serve') {
      cx.fillStyle = 'rgba(0,0,0,.3)';
      cx.beginPath(); cx.ellipse(b.x + 3, b.y + 5, H.phys.R, H.phys.R * .75, 0, 0, H.TAU); cx.fill();
      const g = cx.createRadialGradient(b.x - 4, b.y - 5, 1, b.x, b.y, H.phys.R);
      g.addColorStop(0, '#ffffff'); g.addColorStop(.35, '#cfd4da'); g.addColorStop(1, '#5d646d');
      cx.fillStyle = g;
      cx.beginPath(); cx.arc(b.x, b.y, H.phys.R, 0, H.TAU); cx.fill();
      /* the playfield reflects in the chrome */
      cx.fillStyle = 'rgba(233,221,196,.5)';
      cx.beginPath(); cx.arc(b.x - 3.5, b.y - 4.5, 3.2, 0, H.TAU); cx.fill();
    }

    /* bonus countdown: the units drain visibly */
    if (S.bonusAnim) {
      cx.fillStyle = 'rgba(38,34,28,.85)';
      cx.font = 'bold 24px Georgia, serif';
      cx.textAlign = 'center';
      cx.fillText(`${S.bonusAnim.left} × ${S.bonusAnim.mult}`, 226, 680);
    }

    cx.restore();
  }

  /* ---------- the master loop ---------- */
  function loop(dt, now) {
    H.phys.step(dt);
    H.rules.update();
    draw(now);
  }

  function boot() {
    resize();
    H.ticker.add(loop);
  }

  return { boot, resize, draw, frame: loop };
})();
