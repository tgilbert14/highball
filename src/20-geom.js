/* HIGHBALL — the table. Playfield space is 450x932 (y down), with a 168-unit
   backbox drawn above it (canvas total 450x1100). Every collider is a segment
   or a circle: the top arch and orbit guide are polylines, the flippers are
   rotating capsules, the drop targets are segments that can die.

   Layout, top to bottom: shooter lane up the right side, over the one-way
   gate, around the arch — a hard plunge rides the full orbit to the spinner,
   a soft one drops into the three lit lanes. Three pops underneath, the
   R·A·I·L drop bank on the right, slings and flippers at the bottom. */
H.geo = (() => {
  const W = 450, PH = 932, BB = 168;      /* playfield, backbox */
  const seg = (x1, y1, x2, y2, kind, opts) => ({ x1, y1, x2, y2, kind: kind || 'wall', ...opts });

  const segs = [];

  /* outer walls — the outlane channels end in open floor: the drain is real */
  segs.push(seg(18, 210, 18, 810));                       /* left wall */
  segs.push(seg(402, 196, 402, 810));                     /* right playfield wall (shooter lane inner) */
  segs.push(seg(434, 196, 434, 905));                     /* shooter lane outer */
  segs.push(seg(404, 905, 434, 905, 'floor'));            /* lane floor under the plunger */

  /* the arch: one sweep from the left wall over the top to the lane outer */
  const AC = [226, 210], AR = 208;
  {
    let prev = null;
    for (let i = 0; i <= 28; i++) {
      const a = Math.PI - (i / 28) * Math.PI;
      const p = [AC[0] + Math.cos(a) * AR, AC[1] - Math.sin(a) * AR];
      if (prev) segs.push(seg(prev[0], prev[1], p[0], p[1], 'arch'));
      prev = p;
    }
  }

  /* orbit inner guide: concentric, leaves a 58-unit channel; ends mid-top */
  {
    const R2 = 150;
    let prev = null;
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI - (i / 14) * (Math.PI * 0.44); /* 180deg -> ~101deg */
      const p = [AC[0] + Math.cos(a) * R2, AC[1] - Math.sin(a) * R2];
      if (prev) segs.push(seg(prev[0], prev[1], p[0], p[1], 'guide'));
      prev = p;
    }
    segs.push(seg(76, 210, 76, 420, 'guide'));            /* channel wall continues down */
    segs.push(seg(76, 420, 96, 470, 'guide'));            /* and flares open... */
    segs.push(seg(96, 470, 132, 516, 'guide'));           /* ...aiming the orbit at the sling, not the outlane */
  }

  /* top rollover lane guides (three lanes between four fingers) */
  for (const x of [190, 250, 310]) segs.push(seg(x, 74, x, 148, 'finger'));
  const lanes = [
    { x0: 152, x1: 190, cx: 171, sensorY: 130 },
    { x0: 190, x1: 250, cx: 220, sensorY: 130 },
    { x0: 250, x1: 310, cx: 280, sensorY: 130 },
  ];

  /* slingshots: the diagonal face kicks */
  const slings = [
    { face: seg(120, 750, 92, 688, 'sling'), back: [seg(92, 688, 92, 762, 'slingback'), seg(92, 762, 120, 750, 'slingback')], nx: 1, ny: -0.45, cx: 101, cy: 733 },
    { face: seg(330, 750, 358, 688, 'sling'), back: [seg(358, 688, 358, 762, 'slingback'), seg(358, 762, 330, 750, 'slingback')], nx: -1, ny: -0.45, cx: 349, cy: 733 },
  ];
  for (const s of slings) segs.push(s.face, ...s.back);

  /* in/outlane guides + the floors that feed the flippers */
  segs.push(seg(54, 690, 54, 806));                       /* left outlane guide */
  segs.push(seg(54, 806, 132, 842, 'floor'));             /* left inlane floor spills onto the flipper */
  segs.push(seg(92, 762, 116, 800));                      /* the sling's skirt ends high: the mouth stays open */
  segs.push(seg(366, 690, 366, 806));                     /* right outlane guide */
  segs.push(seg(366, 806, 318, 842, 'floor'));            /* right inlane floor spills onto the flipper */
  segs.push(seg(358, 762, 334, 800));                     /* right sling skirt, mouth open */

  /* the R·A·I·L drop bank: four targets on the right, facing the field */
  const targets = [
    { id: 0, letter: 'R', seg: seg(382, 412, 382, 444, 'target'), up: true },
    { id: 1, letter: 'A', seg: seg(382, 452, 382, 484, 'target'), up: true },
    { id: 2, letter: 'I', seg: seg(382, 492, 382, 524, 'target'), up: true },
    { id: 3, letter: 'L', seg: seg(382, 532, 382, 564, 'target'), up: true },
  ];
  /* cap the channel behind the bank: no pushout chain may sneak in there */
  segs.push(seg(382, 404, 402, 404));
  segs.push(seg(382, 572, 402, 572));

  /* one-way gate at the shooter lane top: playfield side bounces, lane side passes */
  const gate = seg(402, 196, 434, 178, 'gate');

  /* pop bumpers */
  const pops = [
    { x: 150, y: 296, r: 27 },
    { x: 286, y: 268, r: 27 },
    { x: 216, y: 376, r: 27 },
  ];

  /* brass posts (small circles) guarding lanes and gaps */
  const posts = [
    { x: 54, y: 690, r: 7 }, { x: 92, y: 688, r: 7 },
    { x: 366, y: 690, r: 7 }, { x: 358, y: 688, r: 7 },
    { x: 152, y: 74, r: 7 }, { x: 310, y: 74, r: 7 },
    { x: 382, y: 404, r: 6 }, { x: 382, y: 572, r: 6 },
  ];

  /* flippers: pivot, length, capsule radius, rest/stroke angles (radians) */
  /* tip-to-tip EDGE clearance must beat the ball: a center drain has to be
     geometrically possible or a dead ball can bridge the tips forever */
  const flippers = [
    { pivot: [140, 844], len: 68, r: 9.5, rest: 0.46, stroke: -0.42, side: 1, a: 0.46, va: 0 },
    { pivot: [310, 844], len: 68, r: 9.5, rest: Math.PI - 0.46, stroke: Math.PI + 0.42, side: -1, a: Math.PI - 0.46, va: 0 },
  ];

  /* the spinner: lives in the left orbit channel */
  const spinner = { x: 47, y: 330, halfW: 26, spin: 0, vspin: 0 };

  /* insert lamps (drawn as warm glass in the art; lit from the rules) */
  const inserts = {
    lanes: lanes.map(l => ({ x: l.cx, y: 158, r: 9 })),
    bonus: [{ x: 226, y: 560, r: 10, label: '2×' }, { x: 226, y: 596, r: 10, label: '3×' }, { x: 226, y: 632, r: 10, label: '5×' }],
    express: { x: 226, y: 448, r: 15 },
    shootAgain: { x: 226, y: 812, r: 10 },
    rail: targets.map((t, i) => ({ x: 328, y: 428 + i * 40, r: 7 })), /* lamps sit left of the letters */
  };

  /* ---------- the art ---------- */
  function bakePlayfield(ctx, s) {
    /* base stock */
    ctx.save();
    ctx.scale(s, s);
    const g = ctx.createLinearGradient(0, 0, 0, PH);
    g.addColorStop(0, '#eee2ca'); g.addColorStop(1, '#e2d4b4');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, PH);

    /* the top corners beyond the arch are cabinet, not playfield */
    ctx.fillStyle = '#5c1f18';
    ctx.fillRect(0, 0, W, 216);

    /* the desert horizon under the arch: mesas and a signal sunset */
    ctx.save();
    ctx.beginPath(); ctx.arc(AC[0], AC[1], AR - 4, Math.PI, 0); ctx.closePath(); ctx.clip();
    const sky = ctx.createLinearGradient(0, 0, 0, 215);
    sky.addColorStop(0, '#f3c88a'); sky.addColorStop(.7, '#e8a05e'); sky.addColorStop(1, '#d8875a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, 215);
    ctx.fillStyle = '#e8b06a';
    ctx.beginPath(); ctx.arc(226, 152, 38, 0, H.TAU); ctx.fill(); /* the low sun, haloed */
    ctx.fillStyle = '#f3d49a';
    ctx.beginPath(); ctx.arc(226, 152, 27, 0, H.TAU); ctx.fill();
    /* stepped mesa silhouettes */
    ctx.fillStyle = '#a4543a';
    for (const [mx, mw, mh] of [[58, 96, 44], [206, 66, 28], [344, 116, 50]]) {
      ctx.beginPath();
      ctx.moveTo(mx - mw / 2 - 22, 212);
      ctx.lineTo(mx - mw / 2 - 8, 212 - mh * 0.55);
      ctx.lineTo(mx - mw / 2, 212 - mh * 0.55);
      ctx.lineTo(mx - mw / 2 + 8, 212 - mh);
      ctx.lineTo(mx + mw / 2 - 8, 212 - mh);
      ctx.lineTo(mx + mw / 2, 212 - mh * 0.6);
      ctx.lineTo(mx + mw / 2 + 10, 212 - mh * 0.6);
      ctx.lineTo(mx + mw / 2 + 24, 212);
      ctx.closePath(); ctx.fill();
    }
    /* a far train crossing the middle distance */
    ctx.fillStyle = 'rgba(74,47,27,.7)';
    ctx.fillRect(130, 196, 190, 4);
    ctx.fillRect(150, 188, 30, 8); ctx.fillRect(186, 188, 26, 8); ctx.fillRect(218, 188, 26, 8);
    ctx.fillRect(142, 184, 12, 12);
    ctx.restore();

    /* rails run from the flippers to the horizon */
    ctx.strokeStyle = 'rgba(74,47,27,.5)';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(196, 700); ctx.lineTo(219, 232); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(256, 700); ctx.lineTo(233, 232); ctx.stroke();
    ctx.lineWidth = 3;
    for (let i = 0; i < 16; i++) {
      const t = i / 16;
      const y = 700 - t * 460;
      const half = 42 - t * 32;
      ctx.beginPath(); ctx.moveTo(226 - half, y); ctx.lineTo(226 + half, y); ctx.stroke();
    }

    /* pinstripe keylines follow the walls */
    ctx.strokeStyle = '#b8352c';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(AC[0], AC[1], AR - 10, Math.PI, 0); ctx.stroke();
    ctx.strokeStyle = '#2a5b8f';
    ctx.beginPath(); ctx.arc(AC[0], AC[1], AR - 17, Math.PI, 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(42,91,143,.55)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (const sg of segs) {
      if (sg.kind !== 'wall' && sg.kind !== 'guide' && sg.kind !== 'finger' && sg.kind !== 'floor') continue;
      ctx.beginPath(); ctx.moveTo(sg.x1, sg.y1); ctx.lineTo(sg.x2, sg.y2); ctx.stroke();
    }
    /* lane fingers wear red rubber tips */
    ctx.fillStyle = '#b8352c';
    for (const x of [190, 250, 310]) {
      ctx.beginPath(); ctx.arc(x, 74, 5, 0, H.TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(x, 148, 5, 0, H.TAU); ctx.fill();
    }
    /* slingshot bodies: cream kicker with red rubber on the working face */
    for (const s of slings) {
      ctx.beginPath();
      ctx.moveTo(s.face.x1, s.face.y1);
      ctx.lineTo(s.face.x2, s.face.y2);
      ctx.lineTo(s.back[1].x1, s.back[1].y1);
      ctx.closePath();
      ctx.fillStyle = '#e9ddc4';
      ctx.fill();
      ctx.strokeStyle = '#8d2a22'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.strokeStyle = '#b8352c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.face.x1, s.face.y1); ctx.lineTo(s.face.x2, s.face.y2); ctx.stroke();
    }
    /* the shooter lane wears the cabinet tone */
    ctx.fillStyle = 'rgba(74,47,27,.14)';
    ctx.fillRect(404, 196, 30, 710);

    /* lane letters + RAIL letters + wordmarks */
    ctx.fillStyle = '#8d2a22';
    ctx.font = 'bold 22px Georgia, serif';
    ctx.textAlign = 'center';
    for (const t of targets) ctx.fillText(t.letter, 352, (t.seg.y1 + t.seg.y2) / 2 + 8);
    ctx.font = 'small-caps 700 26px Georgia, serif';
    ctx.fillStyle = 'rgba(141,42,34,.85)';
    ctx.fillText('THE EXPRESS', 226, 492);
    ctx.font = 'small-caps 15px Georgia, serif';
    ctx.fillStyle = 'rgba(38,34,28,.62)';
    ctx.fillText('shoot again', 226, 840);
    ctx.fillText('bonus', 226, 528);
    /* the multiplier values print beside their lenses, like 1978 did */
    ctx.font = 'small-caps 600 13px Georgia, serif';
    ctx.fillStyle = 'rgba(141,42,34,.8)';
    ctx.textAlign = 'left';
    ctx.fillText('2×', 244, 565);
    ctx.fillText('3×', 244, 601);
    ctx.fillText('5×', 244, 637);
    ctx.textAlign = 'center';

    /* wood rails outside the field */
    const wood = ctx.createLinearGradient(0, 0, 18, 0);
    wood.addColorStop(0, '#3a2413'); wood.addColorStop(1, '#6d4527');
    ctx.fillStyle = wood; ctx.fillRect(0, 0, 18, PH);
    const wood2 = ctx.createLinearGradient(434, 0, 450, 0);
    wood2.addColorStop(0, '#6d4527'); wood2.addColorStop(1, '#3a2413');
    ctx.fillStyle = wood2; ctx.fillRect(434, 0, 16, PH);

    /* the apron: two printed cards, like the real thing */
    ctx.fillStyle = '#b8352c';
    ctx.beginPath();
    ctx.moveTo(18, 862); ctx.lineTo(180, 918); ctx.lineTo(270, 918); ctx.lineTo(434, 862);
    ctx.lineTo(434, 932); ctx.lineTo(18, 932); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8d2a22'; ctx.lineWidth = 2; ctx.stroke();
    for (const [cx, label] of [[92, 'INSTRUCTIONS'], [358, 'CONTROLS']]) {
      ctx.save();
      ctx.translate(cx, 897);
      ctx.rotate(cx < 226 ? 0.115 : -0.115);
      ctx.fillStyle = '#f2ead6';
      ctx.fillRect(-34, -19, 68, 38);
      ctx.strokeStyle = '#8d2a22'; ctx.lineWidth = 1.5;
      ctx.strokeRect(-31, -16, 62, 32);
      ctx.fillStyle = '#8d2a22';
      ctx.font = '600 6.5px Georgia, serif';
      ctx.fillText(label, 0, -8);
      ctx.fillStyle = 'rgba(51,41,29,.8)';
      for (let i = 0; i < 4; i++) ctx.fillRect(-26, -3 + i * 4, 52 - (i === 3 ? 18 : 0), 1.4);
      ctx.restore();
    }

    /* drain arrows on the outlanes */
    ctx.fillStyle = 'rgba(141,42,34,.5)';
    ctx.font = '13px Georgia, serif';
    ctx.fillText('▼', 36, 742); ctx.fillText('▼', 384, 742);
    ctx.restore();
  }

  function bakeBackbox(ctx, s) {
    ctx.save();
    ctx.scale(s, s);
    /* cabinet head */
    const g = ctx.createLinearGradient(0, 0, 0, BB);
    g.addColorStop(0, '#8d2a22'); g.addColorStop(1, '#6f1f19');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, BB);
    ctx.strokeStyle = '#3a2413'; ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, W - 8, BB - 8);

    /* marque */
    ctx.fillStyle = '#f2ead6';
    ctx.font = 'small-caps 700 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('HIGHBALL', 226, 52);
    ctx.font = 'small-caps 12px Georgia, serif';
    ctx.fillStyle = '#e8c98f';
    ctx.fillText('clear track · full speed', 226, 72);

    /* the locomotive steams under the marque, headed for the score */
    ctx.save();
    ctx.translate(30, 62);
    ctx.fillStyle = '#26221c';
    ctx.fillRect(0, -8, 34, 10);                                   /* boiler */
    ctx.fillRect(34, -14, 12, 16);                                 /* cab */
    ctx.fillRect(6, -14, 5, 6);                                    /* stack */
    ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(-7, 8); ctx.lineTo(0, 8); ctx.closePath(); ctx.fill(); /* cowcatcher */
    for (const wx of [7, 20, 33, 42]) {
      ctx.beginPath(); ctx.arc(wx, 6, 3.6, 0, H.TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgba(242,234,214,.75)';
    for (const [px, py, pr] of [[4, -18, 2.5], [-2, -23, 3.2], [-9, -27, 4]]) {
      ctx.beginPath(); ctx.arc(px, py, pr, 0, H.TAU); ctx.fill();  /* the plume */
    }
    ctx.restore();

    /* score glass: amber seven-segment windows (digits drawn live) */
    ctx.fillStyle = '#1b0d08';
    ctx.fillRect(70, 88, 312, 46);
    ctx.strokeStyle = '#d8b25a'; ctx.lineWidth = 2;
    ctx.strokeRect(70, 88, 312, 46);
    ctx.fillRect(70, 88, 0, 0);
    ctx.fillStyle = '#1b0d08';
    ctx.fillRect(96, 140, 60, 20); ctx.fillRect(296, 140, 60, 20);
    ctx.strokeRect(96, 140, 60, 20); ctx.strokeRect(296, 140, 60, 20);
    ctx.fillStyle = '#e8c98f';
    ctx.font = 'small-caps 10px Georgia, serif';
    ctx.fillText('ball', 126, 136); ctx.fillText('best ×1000', 326, 136);
    ctx.restore();
  }

  return { W, PH, BB, segs, lanes, slings, targets, gate, pops, posts, flippers, spinner, inserts, AC, AR, bakePlayfield, bakeBackbox };
})();
