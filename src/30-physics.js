/* HIGHBALL — physics. A fixed 240 Hz substep world: at the speed cap the
   ball moves less than its own radius per step, so nothing tunnels. The
   flippers are kinematic capsules whose SURFACE VELOCITY does the hitting —
   a moving flipper transfers real momentum, a resting one just cradles.

   Everything eventful lands in an event queue the rules engine drains. */
H.phys = (() => {
  const GEO = H.geo;
  const G = 1680;             /* gravity along the glass, u/s^2 (a 6.5-degree table) */
  const DT = 1 / 240;
  const R = 11;               /* the ball */
  const VMAX = 2400;

  const ball = { x: 418, y: 880, vx: 0, vy: 0, active: false };
  const events = [];
  const cooldowns = new Map();
  const emit = (type, data, cdKey, cdMs) => {
    if (cdKey) {
      const t = performance.now();
      if ((cooldowns.get(cdKey) || 0) > t) return;
      cooldowns.set(cdKey, t + (cdMs || 90));
    }
    events.push({ type, ...data });
  };

  /* ---------- helpers ---------- */
  function hitSeg(sg, rest, grip) {
    const dx = sg.x2 - sg.x1, dy = sg.y2 - sg.y1;
    const len2 = dx * dx + dy * dy;
    let t = ((ball.x - sg.x1) * dx + (ball.y - sg.y1) * dy) / len2;
    t = H.clamp(t, 0, 1);
    const px = sg.x1 + dx * t, py = sg.y1 + dy * t;
    let nx = ball.x - px, ny = ball.y - py;
    const d2 = nx * nx + ny * ny;
    if (d2 >= R * R || d2 === 0) return false;
    const d = Math.sqrt(d2);
    nx /= d; ny /= d;
    /* push out + reflect */
    ball.x += nx * (R - d);
    ball.y += ny * (R - d);
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= (1 + rest) * vn * nx;
      ball.vy -= (1 + rest) * vn * ny;
      /* tangential drag: rails scrub a little speed */
      ball.vx *= grip; ball.vy *= grip;
    }
    return true;
  }

  function hitCircle(cx, cy, cr, rest) {
    let nx = ball.x - cx, ny = ball.y - cy;
    const rr = cr + R;
    const d2 = nx * nx + ny * ny;
    if (d2 >= rr * rr || d2 === 0) return false;
    const d = Math.sqrt(d2);
    nx /= d; ny /= d;
    ball.x = cx + nx * rr;
    ball.y = cy + ny * rr;
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= (1 + rest) * vn * nx;
      ball.vy -= (1 + rest) * vn * ny;
    }
    return { nx, ny };
  }

  /* the flippers: capsule from pivot along current angle */
  function hitFlipper(f) {
    const c = Math.cos(f.a), s = Math.sin(f.a);
    const tipX = f.pivot[0] + c * f.len, tipY = f.pivot[1] + s * f.len;
    const dx = tipX - f.pivot[0], dy = tipY - f.pivot[1];
    const len2 = dx * dx + dy * dy;
    let t = ((ball.x - f.pivot[0]) * dx + (ball.y - f.pivot[1]) * dy) / len2;
    t = H.clamp(t, 0, 1);
    const px = f.pivot[0] + dx * t, py = f.pivot[1] + dy * t;
    let nx = ball.x - px, ny = ball.y - py;
    const rr = f.r + R;
    const d2 = nx * nx + ny * ny;
    if (d2 >= rr * rr || d2 === 0) return false;
    const d = Math.sqrt(d2);
    nx /= d; ny /= d;
    ball.x = px + nx * rr;
    ball.y = py + ny * rr;
    /* surface velocity at the contact: omega x r */
    const rx = px - f.pivot[0], ry = py - f.pivot[1];
    const svx = -f.va * ry, svy = f.va * rx;
    let rvx = ball.vx - svx, rvy = ball.vy - svy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      const rest = 0.42;
      rvx -= (1 + rest) * vn * nx;
      rvy -= (1 + rest) * vn * ny;
      ball.vx = rvx + svx;
      ball.vy = rvy + svy;
      if (Math.abs(f.va) > 1) emit('flipperHit', {}, 'fh', 60);
    }
    return true;
  }

  /* ---------- per-substep ---------- */
  let prevY = ball.y, prevX = ball.x;

  function substep() {
    if (!ball.active) return;
    prevX = ball.x; prevY = ball.y;
    ball.vy += G * DT;
    const sp2 = ball.vx * ball.vx + ball.vy * ball.vy;
    if (sp2 > VMAX * VMAX) {
      const k = VMAX / Math.sqrt(sp2);
      ball.vx *= k; ball.vy *= k;
    }
    ball.x += ball.vx * DT;
    ball.y += ball.vy * DT;

    /* walls + guides (+ the one-way gate: solid only from the playfield side) */
    for (const sg of GEO.segs) {
      if (sg.kind === 'sling' || sg.kind === 'slingback') continue; /* handled with the kick below */
      hitSeg(sg, sg.kind === 'arch' || sg.kind === 'guide' ? 0.42 : 0.5, 0.998);
    }
    {
      const g = GEO.gate;
      const cross = (ball.x - g.x1) * (g.y2 - g.y1) - (ball.y - g.y1) * (g.x2 - g.x1);
      if (cross > 0) { /* above the gate flap: it is a wall; from the lane it swings open */
        if (hitSeg(g, 0.3, 0.99)) emit('gate', {}, 'gate', 300);
      }
    }

    /* slings: the face kicks like a mule — ONCE per visit, not per substep */
    const tNow = performance.now();
    for (let i = 0; i < GEO.slings.length; i++) {
      const s = GEO.slings[i];
      if (hitSeg(s.face, 0.4, 1)) {
        if (tNow - (s._k || 0) > 120) {
          s._k = tNow;
          const n = Math.hypot(s.nx, s.ny);
          ball.vx += (s.nx / n) * 480;
          ball.vy += (s.ny / n) * 480;
          emit('sling', { i }, 'sling' + i, 130);
        }
      }
      for (const b of s.back) hitSeg(b, 0.4, 0.998);
    }

    /* pops: contact fires a radial kick — the kick itself is cooled down,
       or two close walls turn a bumper into a perpetual-motion machine */
    for (let i = 0; i < GEO.pops.length; i++) {
      const p = GEO.pops[i];
      const hit = hitCircle(p.x, p.y, p.r, 0.4);
      if (hit && tNow - (p._k || 0) > 100) {
        p._k = tNow;
        const sp = Math.hypot(ball.vx, ball.vy);
        const boost = Math.max(sp * 0.9, 520);
        ball.vx = hit.nx * boost;
        ball.vy = hit.ny * boost;
        emit('pop', { i }, 'pop' + i, 70);
      }
    }

    /* posts */
    for (const p of GEO.posts) hitCircle(p.x, p.y, p.r, 0.72);

    /* drop targets: standing ones are walls that die when struck */
    for (const t of GEO.targets) {
      if (!t.up) continue;
      if (hitSeg(t.seg, 0.35, 0.99)) {
        t.up = false;
        emit('target', { id: t.id });
      }
    }

    /* flippers */
    for (const f of GEO.flippers) hitFlipper(f);

    /* ---------- sensors (no collision, just witnesses) ---------- */
    /* top lanes */
    for (let i = 0; i < GEO.lanes.length; i++) {
      const l = GEO.lanes[i];
      if (prevY < l.sensorY && ball.y >= l.sensorY && ball.x > l.x0 && ball.x < l.x1) {
        emit('lane', { i }, 'lane' + i, 400);
      }
    }
    /* the spinner: crossing its line in the orbit channel spins it */
    {
      const s = GEO.spinner;
      const crossed = (prevY < s.y && ball.y >= s.y) || (prevY > s.y && ball.y <= s.y);
      if (crossed && ball.x < 80) {
        s.vspin = H.clamp(Math.abs(ball.vy) * 0.045, 6, 46) * (ball.vy > 0 ? 1 : -1);
        emit('spinnerEngage', {}, 'spinE', 200);
      }
    }
    /* in/outlanes: the bands cover the full channels, floors included */
    if (prevY < 820 && ball.y >= 820) {
      if (ball.x > 54 && ball.x < 128) emit('inlane', { side: 0 }, 'in0', 500);
      if (ball.x > 314 && ball.x < 366) emit('inlane', { side: 1 }, 'in1', 500);
      if (ball.x < 54) emit('outlane', { side: 0 }, 'out0', 500);
      if (ball.x > 366 && ball.x < 404) emit('outlane', { side: 1 }, 'out1', 500);
    }

    /* the drain (the shooter lane is not the drain) */
    if (ball.y > 898 && ball.x < 404) {
      ball.active = false;
      emit('drain', {});
    }

    /* anti-wedge watchdog: a ball resting anywhere that isn't a flipper
       cradle gets a whisper of a shake — no table is perfect, ours admits it.
       The one non-cradle rest below the line is the tip-bridge over the
       drain: there, gravity gets the nudge, and the ball goes home. */
    const sp = Math.abs(ball.vx) + Math.abs(ball.vy);
    const bridged = ball.x > 195 && ball.x < 255 && ball.y > 845;
    if (sp < 9 && (ball.y < 820 || bridged)) stillFor += DT; else stillFor = 0;
    if (stillFor > 2.2) {
      stillFor = 0;
      if (bridged) { ball.vy += 150; }
      else {
        ball.vx += (ball.x > 226 ? -1 : 1) * 60;
        ball.vy -= 90;
      }
    }
  }
  let stillFor = 0;

  /* ---------- public step ---------- */
  /* flippers advance INSIDE the substep loop: at 26 rad/s a frame-sized jump
     teleports the blade straight past a cradled ball */
  function advanceFlipper(f, dt) {
    const target = f.pressed ? f.stroke : f.rest;
    const dir = Math.sign(target - f.a);
    const speed = f.pressed ? 26 : 14;
    if (dir !== 0) {
      f.va = dir * speed;
      f.a += f.va * dt;
      if ((dir > 0 && f.a >= target) || (dir < 0 && f.a <= target)) { f.a = target; f.va = 0; }
    } else f.va = 0;
  }

  let acc = 0;
  function step(dtMs) {
    /* the spinner freewheels down (cosmetic rate is fine at frame cadence) */
    const s = GEO.spinner;
    if (Math.abs(s.vspin) > 0.15) {
      const before = Math.floor(s.spin / Math.PI);
      s.spin += s.vspin * dtMs / 1000;
      s.vspin *= Math.pow(0.994, dtMs / (1000 / 240));
      if (Math.floor(s.spin / Math.PI) !== before) emit('spin', {});
    } else s.vspin = 0;

    acc = Math.min(acc + dtMs / 1000, 0.08);
    while (acc >= DT) {
      for (const f of GEO.flippers) advanceFlipper(f, DT);
      substep();
      acc -= DT;
    }
  }

  function serve() {
    ball.x = 418; ball.y = 880;
    ball.vx = 0; ball.vy = 0;
    ball.active = true;
  }
  function launch(power) {
    if (!ball.active) serve();
    ball.vy = -H.clamp(900 + power * 1150, 900, 2100);
    ball.vx = 0;
  }
  function nudge(dx, dy) {
    if (!ball.active) return;
    ball.vx += dx; ball.vy += dy;
    emit('nudge', {}, 'nudge', 220); /* auto-repeat can't machine-gun the tilt bob */
  }
  function drain() { return events; }

  return { ball, step, serve, launch, nudge, events, R };
})();
