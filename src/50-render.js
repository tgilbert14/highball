/* HIGHBALL — render. The art is baked once; every frame only moves what
   moves: lamps, flippers, targets, spinner, ball, and the amber arithmetic
   in the backglass. */
H.render = (() => {
  const GEO = H.geo;
  const cv = document.getElementById('pf');
  const cx = cv.getContext('2d', { alpha: false });
  let s = 1, pfSprite = null, bbSprite = null, ballSprite = null;
  const glowCache = new Map();

  function resize() {
    const r = cv.getBoundingClientRect();
    if (!r.width) return;
    const px = H.DPR();
    const w = Math.round(r.width * px), h = Math.round(r.height * px);
    if (w === cv.width && h === cv.height && pfSprite) return; /* same glass, same bake */
    cv.width = w; cv.height = h;
    s = cv.width / GEO.W;
    const bbH = Math.round(GEO.BB * s);
    bbSprite = document.createElement('canvas');
    bbSprite.width = cv.width; bbSprite.height = bbH;
    GEO.bakeBackbox(bbSprite.getContext('2d'), s);
    pfSprite = document.createElement('canvas');
    pfSprite.width = cv.width; pfSprite.height = cv.height - bbH; /* the two sprites tile exactly */
    GEO.bakePlayfield(pfSprite.getContext('2d'), s);
    glowCache.clear();
    /* the chrome ball, baked once */
    const R = H.phys.R;
    ballSprite = document.createElement('canvas');
    const bd = Math.ceil(R * 2 * s) + 4;
    ballSprite.width = bd; ballSprite.height = bd;
    const bctx = ballSprite.getContext('2d');
    const g = bctx.createRadialGradient(bd / 2 - 4 * s * .8, bd / 2 - 5 * s * .8, 1, bd / 2, bd / 2, R * s);
    g.addColorStop(0, '#ffffff'); g.addColorStop(.35, '#cfd4da'); g.addColorStop(1, '#5d646d');
    bctx.fillStyle = g;
    bctx.beginPath(); bctx.arc(bd / 2, bd / 2, R * s, 0, H.TAU); bctx.fill();
    bctx.fillStyle = 'rgba(233,221,196,.5)';
    bctx.beginPath(); bctx.arc(bd / 2 - 3.5 * s * .8, bd / 2 - 4.5 * s * .8, 3.2 * s, 0, H.TAU); bctx.fill();
    H.ticker.kick();
  }
  addEventListener('resize', () => { clearTimeout(H._rzT); H._rzT = setTimeout(resize, 120); });

  /* ---------- lamps: gradients rasterized once per (radius, look) ---------- */
  function glowSprite(r, hot) {
    const key = Math.round(r) + (hot ? 'h' : 'w');
    let sp = glowCache.get(key);
    if (!sp) {
      const d = Math.ceil(r * 6 * s) + 2;
      sp = document.createElement('canvas');
      sp.width = d; sp.height = d;
      const g2 = sp.getContext('2d');
      const gr = g2.createRadialGradient(d / 2, d / 2, 0, d / 2, d / 2, r * 3 * s);
      gr.addColorStop(0, hot ? 'rgba(255,233,184,1)' : 'rgba(255,184,77,.95)');
      gr.addColorStop(.4, 'rgba(255,184,77,.5)');
      gr.addColorStop(1, 'rgba(255,184,77,0)');
      g2.fillStyle = gr;
      g2.fillRect(0, 0, d, d);
      g2.fillStyle = hot ? '#fff6e0' : '#ffdf9e';
      g2.beginPath(); g2.arc(d / 2, d / 2, r * s, 0, H.TAU); g2.fill();
      g2.strokeStyle = 'rgba(141,42,34,.5)'; g2.lineWidth = 1.2 * s;
      g2.stroke();
      glowCache.set(key, sp);
    }
    return sp;
  }
  function lamp(x, y, r, on, hot, warmth) {
    if (!on) {
      /* an unlit insert is still a lens in the wood — and a warming one glows */
      cx.fillStyle = 'rgba(38,34,28,.18)';
      cx.beginPath(); cx.arc(x, y, r * .85, 0, H.TAU); cx.fill();
      if (warmth > 0.03) {
        cx.save();
        cx.globalAlpha = warmth * 0.6;
        const sp = glowSprite(r, false);
        cx.drawImage(sp, x - sp.width / 2 / s, y - sp.height / 2 / s, sp.width / s, sp.height / s);
        cx.restore();
      }
      return;
    }
    const sp = glowSprite(r, !!hot);
    cx.drawImage(sp, x - sp.width / 2 / s, y - sp.height / 2 / s, sp.width / s, sp.height / s);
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
    const str = String(n % 10 ** count).padStart(count, '0'); /* a 1978 glass ROLLS OVER */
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
    /* opaque context; the two sprites repaint every pixel — no clear needed */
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
      /* the match: a tens digit drawn in the glass at game's end */
      if (S.matchNum !== null && gover) {
        const hit = (S.flash.get('match') || 0) > t;
        cx.font = 'small-caps 700 11px Georgia, serif';
        cx.fillStyle = hit ? '#fff3d8' : 'rgba(255,184,77,.6)';
        cx.fillText(`match ${String(S.matchNum).padStart(2, '0')}${hit ? ' · FREE GAME' : ''}`, 226, 82);
      }
      if (S.flash.get('tilt') > t || S.tilted) {
        cx.fillStyle = '#e05545';
        cx.fillText('TILT', 226, 84);
      }
      /* the locomotive works when the machine does: steam while the ball is
         live, a hard plume during THE EXPRESS or the Doubleheader */
      if (!rm && (S.mode === 'play' || S.mode === 'serve')) {
        const hard = H.rules.express() || S.doubleheader;
        const rate = hard ? 260 : 620;
        for (let k = 0; k < 3; k++) {
          const p = ((t / rate) + k / 3) % 1;
          const px2 = 38 - p * 16 - k * 3;
          const py2 = 44 - p * 26;
          cx.fillStyle = `rgba(242,234,214,${(1 - p) * (hard ? .8 : .45)})`;
          cx.beginPath(); cx.arc(px2, py2, 2 + p * (hard ? 6 : 4), 0, H.TAU); cx.fill();
        }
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
      /* the boiler warms visibly: the insert glows with spinner progress */
      const warmth = ex ? 0 : S.spins / S.SPINS_FOR_EXPRESS;
      lamp(ins.express.x, ins.express.y, ins.express.r, strobe || F('express') && rm || chase === 6, true, warmth);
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

    /* the balls (with a chrome smear when one outruns the frame rate) */
    const R = H.phys.R;
    for (const b of H.phys.balls) {
      const show = b.active || (b === H.phys.ball && S.mode === 'serve');
      if (!show) { b._lx = undefined; continue; }
      if (b._lx !== undefined && b.active && !rm) {
        const dist = Math.hypot(b.x - b._lx, b.y - b._ly);
        if (dist > R * 1.6 && dist < 90) {
          const g = cx.createLinearGradient(b._lx, b._ly, b.x, b.y);
          g.addColorStop(0, 'rgba(207,212,218,0)');
          g.addColorStop(1, 'rgba(207,212,218,.4)');
          cx.strokeStyle = g;
          cx.lineCap = 'round';
          cx.lineWidth = R * 1.5;
          cx.beginPath(); cx.moveTo(b._lx, b._ly); cx.lineTo(b.x, b.y); cx.stroke();
        }
      }
      b._lx = b.x; b._ly = b.y;
      cx.fillStyle = 'rgba(0,0,0,.3)';
      cx.beginPath(); cx.ellipse(b.x + 3, b.y + 5, R, R * .75, 0, 0, H.TAU); cx.fill();
      if (ballSprite) cx.drawImage(ballSprite, b.x - ballSprite.width / 2 / s, b.y - ballSprite.height / 2 / s, ballSprite.width / s, ballSprite.height / s);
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
  let quiet = 0;
  function loop(dt, now) {
    H.phys.step(dt);
    H.rules.update();
    const S = H.rules.S;
    const rm = H.rm.matches;
    /* game over is a still machine: draw a few settle frames, then park */
    if (S.mode === 'over' && !H.phys.ball.active) {
      if (quiet++ > 8) { H.render.parked = true; return false; }
    } else if (S.mode === 'attract') {
      /* nothing in attract changes faster than the lamp chase: repaint at
         chase cadence (or a gentle 2Hz under reduced motion), not 60fps */
      const every = rm ? 500 : 100;
      if (now - (loop._atT || 0) < every) return;
      loop._atT = now;
    } else quiet = 0;
    draw(now);
  }

  function wake() {
    quiet = 0;
    if (H.render.parked) { H.render.parked = false; H.ticker.add(loop); }
    H.ticker.kick();
  }

  function boot() {
    resize();
    H.ticker.add(loop);
  }

  return { boot, resize, draw, frame: loop, wake };
})();
