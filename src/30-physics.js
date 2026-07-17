/* HIGHBALL — physics. A fixed 240 Hz substep world: at the speed cap a ball
   moves less than its own radius per step, so nothing tunnels. The flippers
   are kinematic capsules whose SURFACE VELOCITY does the hitting — a moving
   flipper transfers real momentum, a resting one just cradles.

   There can be TWO balls (THE DOUBLEHEADER): they collide with each other
   like the equal-mass steel they are. Everything eventful lands in an event
   queue the rules engine drains. */
H.phys = (() => {
  const GEO = H.geo;
  const G = 1680;             /* gravity along the glass, u/s^2 (a 6.5-degree table) */
  const DT = 1 / 240;
  const R = 11;               /* the ball */
  const VMAX = 2400;

  const mkBall = () => ({ x: 418, y: 880, vx: 0, vy: 0, active: false, px: 418, py: 880, still: 0 });
  const balls = [mkBall(), mkBall()];
  const ball = balls[0];      /* the primary: serve/launch/save live here */
  let cur = ball;             /* the ball currently being stepped */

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

  /* ---------- helpers (all act on `cur`) ---------- */
  function hitSeg(sg, rest, grip) {
    const dx = sg.x2 - sg.x1, dy = sg.y2 - sg.y1;
    const len2 = dx * dx + dy * dy;
    let t = ((cur.x - sg.x1) * dx + (cur.y - sg.y1) * dy) / len2;
    t = H.clamp(t, 0, 1);
    const px = sg.x1 + dx * t, py = sg.y1 + dy * t;
    let nx = cur.x - px, ny = cur.y - py;
    const d2 = nx * nx + ny * ny;
    if (d2 >= R * R || d2 === 0) return false;
    const d = Math.sqrt(d2);
    nx /= d; ny /= d;
    cur.x += nx * (R - d);
    cur.y += ny * (R - d);
    const vn = cur.vx * nx + cur.vy * ny;
    if (vn < 0) {
      cur.vx -= (1 + rest) * vn * nx;
      cur.vy -= (1 + rest) * vn * ny;
      cur.vx *= grip; cur.vy *= grip;
    }
    return true;
  }

  function hitCircle(cx, cy, cr, rest) {
    let nx = cur.x - cx, ny = cur.y - cy;
    const rr = cr + R;
    const d2 = nx * nx + ny * ny;
    if (d2 >= rr * rr || d2 === 0) return false;
    const d = Math.sqrt(d2);
    nx /= d; ny /= d;
    cur.x = cx + nx * rr;
    cur.y = cy + ny * rr;
    const vn = cur.vx * nx + cur.vy * ny;
    if (vn < 0) {
      cur.vx -= (1 + rest) * vn * nx;
      cur.vy -= (1 + rest) * vn * ny;
    }
    return { nx, ny };
  }

  function hitFlipper(f) {
    const c = Math.cos(f.a), s = Math.sin(f.a);
    const dx = c * f.len, dy = s * f.len;
    const len2 = dx * dx + dy * dy;
    let t = ((cur.x - f.pivot[0]) * dx + (cur.y - f.pivot[1]) * dy) / len2;
    t = H.clamp(t, 0, 1);
    const px = f.pivot[0] + dx * t, py = f.pivot[1] + dy * t;
    let nx = cur.x - px, ny = cur.y - py;
    const rr = f.r + R;
    const d2 = nx * nx + ny * ny;
    if (d2 >= rr * rr || d2 === 0) return false;
    const d = Math.sqrt(d2);
    nx /= d; ny /= d;
    cur.x = px + nx * rr;
    cur.y = py + ny * rr;
    const rx = px - f.pivot[0], ry = py - f.pivot[1];
    const svx = -f.va * ry, svy = f.va * rx;
    let rvx = cur.vx - svx, rvy = cur.vy - svy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      const rest = 0.42;
      rvx -= (1 + rest) * vn * nx;
      rvy -= (1 + rest) * vn * ny;
      cur.vx = rvx + svx;
      cur.vy = rvy + svy;
      if (Math.abs(f.va) > 1) emit('flipperHit', {}, 'fh', 60);
    }
    return true;
  }

  /* two locomotives on one track: equal-mass elastic exchange */
  function hitBalls(a, b) {
    let nx = b.x - a.x, ny = b.y - a.y;
    const d2 = nx * nx + ny * ny;
    const rr = R * 2;
    if (d2 >= rr * rr || d2 === 0) return;
    const d = Math.sqrt(d2);
    nx /= d; ny /= d;
    const push = (rr - d) / 2;
    a.x -= nx * push; a.y -= ny * push;
    b.x += nx * push; b.y += ny * push;
    const van = a.vx * nx + a.vy * ny;
    const vbn = b.vx * nx + b.vy * ny;
    if (van - vbn > 0) {
      const rest = 0.93;
      const ex = (van - vbn) * rest;
      a.vx -= ex * nx; a.vy -= ex * ny;
      b.vx += ex * nx; b.vy += ex * ny;
      emit('clank', {}, 'clank', 120);
    }
  }

  /* ---------- per-substep, per-ball ---------- */
  function substepBall(b) {
    cur = b;
    b.px = b.x; b.py = b.y;
    b.vy += G * DT;
    const sp2 = b.vx * b.vx + b.vy * b.vy;
    if (sp2 > VMAX * VMAX) {
      const k = VMAX / Math.sqrt(sp2);
      b.vx *= k; b.vy *= k;
    }
    b.x += b.vx * DT;
    b.y += b.vy * DT;

    for (const sg of GEO.segs) {
      if (sg.kind === 'sling' || sg.kind === 'slingback') continue;
      hitSeg(sg, sg.kind === 'arch' || sg.kind === 'guide' ? 0.42 : 0.5, 0.998);
    }
    {
      const g = GEO.gate;
      const cross = (b.x - g.x1) * (g.y2 - g.y1) - (b.y - g.y1) * (g.x2 - g.x1);
      if (cross > 0) {
        if (hitSeg(g, 0.3, 0.99)) emit('gate', {}, 'gate', 300);
      }
    }

    const tNow = performance.now();
    for (let i = 0; i < GEO.slings.length; i++) {
      const s = GEO.slings[i];
      if (hitSeg(s.face, 0.4, 1)) {
        if (tNow - (s._k || 0) > 120) {
          s._k = tNow;
          const n = Math.hypot(s.nx, s.ny);
          b.vx += (s.nx / n) * 480;
          b.vy += (s.ny / n) * 480;
          emit('sling', { i }, 'sling' + i, 130);
        }
      }
      for (const bk of s.back) hitSeg(bk, 0.4, 0.998);
    }

    for (let i = 0; i < GEO.pops.length; i++) {
      const p = GEO.pops[i];
      const hit = hitCircle(p.x, p.y, p.r, 0.4);
      if (hit && tNow - (p._k || 0) > 100) {
        p._k = tNow;
        const sp = Math.hypot(b.vx, b.vy);
        const boost = Math.max(sp * 0.9, 520);
        b.vx = hit.nx * boost;
        b.vy = hit.ny * boost;
        emit('pop', { i }, 'pop' + i, 70);
      }
    }

    for (const p of GEO.posts) hitCircle(p.x, p.y, p.r, 0.72);

    for (const t of GEO.targets) {
      if (!t.up) continue;
      if (hitSeg(t.seg, 0.35, 0.99)) {
        t.up = false;
        emit('target', { id: t.id });
      }
    }

    for (const f of GEO.flippers) hitFlipper(f);

    /* sensors */
    for (let i = 0; i < GEO.lanes.length; i++) {
      const l = GEO.lanes[i];
      if (b.py < l.sensorY && b.y >= l.sensorY && b.x > l.x0 && b.x < l.x1) {
        emit('lane', { i }, 'lane' + i, 400);
      }
    }
    {
      const s = GEO.spinner;
      const crossed = (b.py < s.y && b.y >= s.y) || (b.py > s.y && b.y <= s.y);
      if (crossed && b.x < 80) {
        s.vspin = H.clamp(Math.abs(b.vy) * 0.045, 6, 46) * (b.vy > 0 ? 1 : -1);
        emit('spinnerEngage', {}, 'spinE', 200);
      }
    }
    if (b.py < 820 && b.y >= 820) {
      if (b.x > 54 && b.x < 100) emit('inlane', { side: 0 }, 'in0', 500);
      if (b.x > 350 && b.x < 366) emit('inlane', { side: 1 }, 'in1', 500);
      if (b.x < 54) emit('outlane', { side: 0 }, 'out0', 500);
      if (b.x > 366 && b.x < 404) emit('outlane', { side: 1 }, 'out1', 500);
    }

    /* the drain (the shooter lane is not the drain) */
    if (b.y > 898 && b.x < 404) {
      b.active = false;
      emit('drain', {});
    }

    /* anti-wedge watchdog: a resting ball anywhere that isn't a flipper
       cradle gets a whisper of a shake */
    const sp = Math.abs(b.vx) + Math.abs(b.vy);
    if (sp < 9 && b.y < 820) b.still += DT; else b.still = 0;
    if (b.still > 2.2) {
      b.still = 0;
      b.vx += (b.x > 226 ? -1 : 1) * 60;
      b.vy -= 90;
    }
  }

  /* ---------- public step ---------- */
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
      for (const b of balls) if (b.active) substepBall(b);
      if (balls[0].active && balls[1].active) hitBalls(balls[0], balls[1]);
      acc -= DT;
    }
  }

  function serve() {
    ball.x = 418; ball.y = 880;
    ball.vx = 0; ball.vy = 0;
    ball.active = true;
    balls[1].active = false;
  }
  function launch(power) {
    if (!ball.active) serve();
    ball.vy = -H.clamp(900 + power * 1150, 900, 2100);
    ball.vx = 0;
  }
  /* the second locomotive: dispatched from the lane under full steam */
  function dispatchSecond() {
    const b = balls[1];
    if (b.active) return false;
    b.x = 418; b.y = 880; b.px = 418; b.py = 880;
    b.vx = 0; b.vy = -2050;
    b.still = 0;
    b.active = true;
    return true;
  }
  function liveCount() { return balls.reduce((n, b) => n + (b.active ? 1 : 0), 0); }
  function nudge(dx, dy) {
    if (!liveCount()) return;
    for (const b of balls) if (b.active) { b.vx += dx; b.vy += dy; }
    emit('nudge', {}, 'nudge', 220);
  }

  return { ball, balls, step, serve, launch, dispatchSecond, liveCount, nudge, events, R };
})();
