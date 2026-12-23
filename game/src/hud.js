// hud.js — high-contrast HUD (position, lap, timer, held item slot, minimap,
// speedometer, warnings/callouts) plus title, pause and finish overlays.
(function () {
  'use strict';
  const LD = window.LD;
  const H = (LD.hud = { buttons: [] });

  function panel(ctx, x, y, w, h, r, borderCol) {
    ctx.fillStyle = LD.PAL.hudBg;
    ctx.strokeStyle = borderCol || LD.PAL.hudEdge;
    ctx.lineWidth = 2.5;
    LD.roundRect(ctx, x, y, w, h, r || 12);
    ctx.fill();
    ctx.stroke();
  }

  function addButton(ctx, id, label, x, y, w, h, primary) {
    const mx = LD.input ? LD.input.mouseX : -1;
    const my = LD.input ? LD.input.mouseY : -1;
    const hover = mx >= x && mx <= x + w && my >= y && my <= y + h;
    H.buttons.push({ id, x, y, w, h });

    ctx.save();
    ctx.fillStyle = primary
      ? (hover ? '#ff5c48' : '#d8323a')
      : (hover ? 'rgba(65,42,82,0.95)' : 'rgba(30,18,40,0.9)');
    ctx.strokeStyle = hover ? '#fff2c2' : LD.PAL.gold;
    ctx.lineWidth = primary ? 3 : 2;
    LD.roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff8ea';
    ctx.font = LD.font(primary ? 22 : 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.restore();
  }

  H.hitTest = function (x, y) {
    for (let i = H.buttons.length - 1; i >= 0; i--) {
      const b = H.buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
    }
    return null;
  };

  H.drawItemIcon = function (ctx, type, cx, cy, sz) {
    ctx.save();
    ctx.translate(cx, cy);
    const s = sz / 40;
    ctx.scale(s, s);
    switch (type) {
      case 'chili':
        // Bright red curved chili pepper with green stem & flame aura
        ctx.fillStyle = '#ff3b2f';
        ctx.strokeStyle = '#5a0e0a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-12, 10);
        ctx.quadraticCurveTo(4, 16, 15, -4);
        ctx.quadraticCurveTo(10, -14, 2, -6);
        ctx.quadraticCurveTo(-2, 4, -12, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#4fdc6a';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(10, -9);
        ctx.quadraticCurveTo(14, -16, 18, -14);
        ctx.stroke();
        ctx.fillStyle = '#ffcf5a';
        ctx.beginPath();
        ctx.arc(-2, 4, 3, 0, LD.TAU);
        ctx.fill();
        break;

      case 'shield':
        // Glowing red/gold festival lantern inside golden shield ring
        ctx.strokeStyle = '#ffcf5a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, LD.TAU);
        ctx.stroke();
        ctx.fillStyle = '#ff4436';
        ctx.beginPath();
        ctx.ellipse(0, 0, 11, 13, 0, 0, LD.TAU);
        ctx.fill();
        ctx.strokeStyle = '#ffcf5a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 5, 13, 0, 0, LD.TAU);
        ctx.stroke();
        ctx.fillStyle = '#ffcf5a';
        ctx.fillRect(-5, -14, 10, 3);
        ctx.fillRect(-5, 11, 10, 3);
        break;

      case 'slick':
        // Oil puddle + plump pleated dumpling
        ctx.fillStyle = '#c98820';
        ctx.beginPath();
        ctx.ellipse(0, 8, 17, 8, 0, 0, LD.TAU);
        ctx.fill();
        ctx.fillStyle = '#fff3d6';
        ctx.strokeStyle = '#7a5828';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-13, 5);
        ctx.quadraticCurveTo(0, -16, 13, 5);
        ctx.quadraticCurveTo(0, 11, -13, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#c9a060';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-6, -3); ctx.lineTo(-4, 4);
        ctx.moveTo(0, -5); ctx.lineTo(0, 5);
        ctx.moveTo(6, -3); ctx.lineTo(4, 4);
        ctx.stroke();
        break;

      case 'cracker':
        // Red & gold firecracker rocket angled up-right with spark
        ctx.rotate(-0.65);
        ctx.fillStyle = '#e52b2b';
        ctx.strokeStyle = '#1a0a0c';
        ctx.lineWidth = 2;
        LD.roundRect(ctx, -12, -7, 22, 14, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffcf5a';
        ctx.fillRect(-6, -6.5, 4, 13);
        ctx.fillRect(2, -6.5, 4, 13);
        ctx.beginPath();
        ctx.moveTo(10, -7); ctx.lineTo(19, 0); ctx.lineTo(10, 7); ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff29c';
        LD.starPath(ctx, -16, 0, 7, 5);
        ctx.fill();
        break;
    }
    ctx.restore();
  };

  function drawTopLeft(ctx, R) {
    const p = R.player;
    panel(ctx, 20, 18, 250, 96, 14);

    // Big Position
    const placeCol = p.place === 1 ? '#ffcf5a' : p.place === 2 ? '#e2e8f0' : p.place === 3 ? '#f09c5a' : '#fff6e6';
    ctx.fillStyle = placeCol;
    ctx.font = LD.font(48);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(String(p.place), 36, 24);

    const nw = ctx.measureText(String(p.place)).width;
    ctx.font = LD.font(20);
    ctx.fillText(LD.ordinal(p.place), 38 + nw, 32);
    ctx.fillStyle = 'rgba(255,246,230,0.6)';
    ctx.font = LD.font(15);
    ctx.fillText('/ ' + R.karts.length, 38 + nw, 56);

    // Lap & Timer on the right side of the panel
    const lapDisp = Math.min(R.TOTAL_LAPS, p.lap + 1);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#22e0f0';
    ctx.font = LD.font(22);
    ctx.fillText('LAP ' + lapDisp + ' / ' + R.TOTAL_LAPS, 254, 30);

    ctx.fillStyle = '#fff6e6';
    ctx.font = LD.font(24);
    ctx.fillText(LD.fmtTime(R.t), 254, 62);
  }

  function drawItemSlot(ctx, R) {
    const p = R.player;
    const cx = LD.W * 0.5;
    const boxW = 92, boxH = 92;
    const bx = cx - boxW / 2, by = 16;

    const hasItem = !!p.item || p.rolling > 0;
    panel(ctx, bx, by, boxW, boxH, 16, hasItem ? '#ffcf5a' : 'rgba(255,179,71,0.45)');

    if (p.rolling > 0) {
      const idx = Math.floor(R.t * 16) % LD.items.LIST.length;
      H.drawItemIcon(ctx, LD.items.LIST[idx], cx, by + 44, 54);
    } else if (p.item) {
      H.drawItemIcon(ctx, p.item, cx, by + 42, 58);
      // Name pill below box
      const name = LD.items.NAMES[p.item];
      ctx.font = LD.font(13);
      const tw = ctx.measureText(name).width + 24;
      panel(ctx, cx - tw / 2, by + boxH + 6, tw, 24, 8, '#ffcf5a');
      ctx.fillStyle = '#ffcf5a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, cx, by + boxH + 18);

      // [SPACE] hint
      ctx.fillStyle = 'rgba(255,246,230,0.85)';
      ctx.font = LD.font(11);
      ctx.fillText('[SPACE]', cx, by + boxH - 9);
    } else {
      ctx.fillStyle = 'rgba(255,246,230,0.28)';
      ctx.font = LD.font(13);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ITEM', cx, by + 46);
    }

    // Active Shield bar if player has shield up
    if (p.shield > 0) {
      const sw = 130;
      const sx = cx - sw / 2;
      const sy = by + boxH + (p.item ? 36 : 10);
      panel(ctx, sx, sy, sw, 22, 8, '#ffcf5a');
      ctx.fillStyle = '#ffcf5a';
      ctx.font = LD.font(12);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SHIELD ' + p.shield.toFixed(1) + 's', cx, sy + 11);
    }
  }

  function drawMinimap(ctx, R) {
    const mm = LD.scenery.minimap;
    if (!mm) return;
    const pad = 10;
    const w = mm.w + pad * 2;
    const h = mm.h + pad * 2;
    const x = LD.W - w - 20;
    const y = 18;
    panel(ctx, x, y, w, h, 14);
    ctx.drawImage(mm.canvas, x + pad, y + pad);

    // Draw all 8 karts on minimap
    for (const k of R.karts) {
      if (k.isPlayer) continue;
      const mx = x + pad + k.x * mm.sc + mm.ox;
      const my = y + pad + k.y * mm.sc + mm.oy;
      ctx.fillStyle = k.color;
      ctx.strokeStyle = '#0a0610';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx, my, 4.5, 0, LD.TAU);
      ctx.fill();
      ctx.stroke();
    }
    const p = R.player;
    const px = x + pad + p.x * mm.sc + mm.ox;
    const py = y + pad + p.y * mm.sc + mm.oy;
    ctx.fillStyle = p.color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(px, py, 6.5, 0, LD.TAU);
    ctx.fill();
    ctx.stroke();

    // Small mute toggle button under minimap
    const muted = LD.audio && LD.audio.muted;
    addButton(ctx, 'mute', muted ? 'SOUND: OFF [M]' : 'SOUND: ON [M]', LD.W - 156, y + h + 8, 136, 30, false);
  }

  function drawSpeedometer(ctx, R) {
    const p = R.player;
    const w = 224, h = 84;
    const x = LD.W - w - 20;
    const y = LD.H - h - 20;
    panel(ctx, x, y, w, h, 14, p.boost > 0 ? '#ff6a1f' : LD.PAL.hudEdge);

    const kmh = Math.round(p.speed * 0.25);
    ctx.fillStyle = p.boost > 0 ? '#ffcf5a' : '#fff6e6';
    ctx.font = LD.font(40);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(String(kmh), x + 150, y + 12);

    ctx.fillStyle = 'rgba(255,246,230,0.65)';
    ctx.font = LD.font(15);
    ctx.textAlign = 'left';
    ctx.fillText('KM/H', x + 156, y + 32);

    // Speed bar
    const bx = x + 16, by = y + 60, bw = w - 32, bh = 12;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    LD.roundRect(ctx, bx, by, bw, bh, 6);
    ctx.fill();

    const frac = LD.clamp(p.speed / (LD.karts.MAX + LD.karts.BOOST_ADD), 0, 1);
    const barCol = p.boost > 0 ? '#ff6a1f' : p.drifting && p.driftTier > 0 ? LD.karts.TIER_COLORS[p.driftTier - 1] : '#22e0f0';
    if (frac > 0.01) {
      ctx.fillStyle = barCol;
      LD.roundRect(ctx, bx, by, Math.max(10, bw * frac), bh, 6);
      ctx.fill();
    }

    // Drift tier or Boost status pill above speedometer
    if (p.boost > 0) {
      panel(ctx, x + 28, y - 34, 168, 28, 8, '#ff6a1f');
      ctx.fillStyle = '#ffcf5a';
      ctx.font = LD.font(14);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.boostFrom === 'chili' ? 'CHILI BOOST!' : 'DRIFT BOOST!', x + 112, y - 20);
    } else if (p.drifting) {
      const col = p.driftTier > 0 ? LD.karts.TIER_COLORS[p.driftTier - 1] : '#fff4d0';
      panel(ctx, x + 28, y - 34, 168, 28, 8, col);
      ctx.fillStyle = col;
      ctx.font = LD.font(14);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.driftTier > 0 ? 'DRIFT TIER ' + p.driftTier : 'DRIFTING...', x + 112, y - 20);
    }
  }

  function drawCallouts(ctx, R) {
    const cx = LD.W * 0.5;

    // Countdown 3-2-1 / GO!
    if (R.phase === 'countdown') {
      const num = Math.max(1, Math.ceil(R.countdown));
      const frac = R.countdown - Math.floor(R.countdown);
      const sc = 1 + frac * 0.35;
      ctx.save();
      ctx.translate(cx, LD.H * 0.36);
      ctx.scale(sc, sc);
      ctx.font = LD.font(96);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#1a0a14';
      ctx.strokeText(String(num), 0, 0);
      ctx.fillStyle = num === 1 ? '#ff4436' : '#ffcf5a';
      ctx.fillText(String(num), 0, 0);
      ctx.restore();
    } else if (R.goBanner > 0) {
      ctx.save();
      ctx.translate(cx, LD.H * 0.34);
      ctx.globalAlpha = Math.min(1, R.goBanner * 2);
      ctx.font = LD.font(88);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#1a0a14';
      ctx.strokeText('GO!', 0, 0);
      ctx.fillStyle = '#4fdc6a';
      ctx.fillText('GO!', 0, 0);
      ctx.restore();
    }

    // Incoming firecracker warning
    if (R.phase === 'race' && LD.items.incomingFor(R.player)) {
      const flash = Math.floor(R.t * 10) % 2 === 0;
      panel(ctx, cx - 120, 155, 240, 36, 10, flash ? '#ff3b30' : '#ffcf5a');
      ctx.fillStyle = flash ? '#ff4436' : '#ffcf5a';
      ctx.font = LD.font(18);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('! INCOMING FIRECRACKER !', cx, 173);
    }

    // Wrong way warning
    if (R.phase === 'race' && R.player.wrongWay > 0.4) {
      panel(ctx, cx - 115, 200, 230, 40, 10, '#ff3b30');
      ctx.fillStyle = '#ff4436';
      ctx.font = LD.font(22);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('WRONG WAY!', cx, 220);
    }

    // Toasts
    let ty = 170;
    for (const toast of R.toasts) {
      const a = Math.min(1, toast.t * 2.5);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = LD.font(24);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(14,8,20,0.85)';
      ctx.strokeText(toast.text, cx, ty);
      ctx.fillStyle = toast.color;
      ctx.fillText(toast.text, cx, ty);
      ctx.restore();
      ty += 32;
    }
  }

  function drawControlsStrip(ctx) {
    const text = 'WASD / ARROWS Drive   •   SHIFT Drift   •   SPACE Item   •   P Pause   •   R Restart   •   M Mute';
    ctx.font = LD.font(13, 'normal');
    const w = ctx.measureText(text).width + 28;
    const x = 20, y = LD.H - 46;
    ctx.fillStyle = 'rgba(18,10,26,0.72)';
    LD.roundRect(ctx, x, y, w, 28, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,246,230,0.82)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 14, y + 14);
  }

  function drawTitleOverlay(ctx) {
    const cx = LD.W * 0.5;
    // Upper title banner (keeps the 8-kart starting grid completely clear in the middle!)
    panel(ctx, cx - 320, 18, 640, 102, 16, '#ffcf5a');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffcf5a';
    ctx.font = LD.font(44);
    ctx.fillText('LANTERN DRIFT', cx, 56);
    ctx.fillStyle = '#fff0d6';
    ctx.font = LD.font(18);
    ctx.fillText('NIGHT MARKET GRAND PRIX  •  3 LAPS  •  8 RACERS', cx, 96);

    // Prominent start button at bottom-center
    addButton(ctx, 'start', 'START RACE  [ENTER]', cx - 155, LD.H - 118, 310, 56, true);
  }

  function drawPauseOverlay(ctx) {
    const cx = LD.W * 0.5, cy = LD.H * 0.5;
    ctx.fillStyle = 'rgba(10,5,16,0.62)';
    ctx.fillRect(0, 0, LD.W, LD.H);

    panel(ctx, cx - 190, cy - 135, 380, 270, 18, '#ffcf5a');
    ctx.fillStyle = '#ffcf5a';
    ctx.font = LD.font(36);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', cx, cy - 88);

    addButton(ctx, 'resume', 'RESUME  [P]', cx - 125, cy - 38, 250, 44, true);
    addButton(ctx, 'restart', 'RESTART RACE  [R]', cx - 125, cy + 18, 250, 42, false);
    const muted = LD.audio && LD.audio.muted;
    addButton(ctx, 'mute', muted ? 'UNMUTE AUDIO  [M]' : 'MUTE AUDIO  [M]', cx - 125, cy + 72, 250, 42, false);
  }

  function drawFinishOverlay(ctx, R) {
    const cx = LD.W * 0.5;
    const p = R.player;

    ctx.fillStyle = 'rgba(12,6,20,0.58)';
    ctx.fillRect(0, 0, LD.W, LD.H);

    const cardW = 680, cardH = 540;
    const x = cx - cardW / 2, y = 86;
    panel(ctx, x, y, cardW, cardH, 20, '#ffcf5a');

    // Header
    const place = p.finishPlace || p.place;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = place === 1 ? '#ffcf5a' : '#22e0f0';
    ctx.font = LD.font(44);
    ctx.fillText(place === 1 ? '1ST PLACE  —  VICTORY!' : place + LD.ordinal(place) + ' PLACE  —  FINISH!', cx, y + 48);

    ctx.fillStyle = '#fff0d6';
    ctx.font = LD.font(17);
    const bestLap = p.lapTimes.length ? Math.min.apply(null, p.lapTimes) : 0;
    ctx.fillText(
      'TOTAL TIME  ' + LD.fmtTime(p.finishTime || R.t) + (bestLap > 0 ? '    •    BEST LAP  ' + LD.fmtTime(bestLap) : ''),
      cx, y + 86
    );

    // Table header
    const tx = x + 36, tw = cardW - 72;
    let ry = y + 122;
    ctx.fillStyle = 'rgba(255,207,90,0.75)';
    ctx.font = LD.font(13);
    ctx.textAlign = 'left';
    ctx.fillText('POS', tx + 10, ry);
    ctx.fillText('RACER', tx + 86, ry);
    ctx.textAlign = 'right';
    ctx.fillText('TOTAL TIME', tx + tw - 140, ry);
    ctx.fillText('BEST LAP', tx + tw - 12, ry);

    ry += 16;
    const list = R.standings || R.karts;
    list.forEach((k, idx) => {
      const rowH = 38;
      const isP = k.isPlayer;
      ctx.fillStyle = isP ? 'rgba(34,224,240,0.22)' : (idx % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.16)');
      LD.roundRect(ctx, tx, ry, tw, rowH - 4, 8);
      ctx.fill();
      if (isP) {
        ctx.strokeStyle = '#22e0f0';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      const midY = ry + (rowH - 4) / 2;
      const pos = k.finishPlace || (idx + 1);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pos === 1 ? '#ffcf5a' : '#fff6e6';
      ctx.font = LD.font(18);
      ctx.fillText(pos + LD.ordinal(pos), tx + 10, midY);

      // Colour swatch
      ctx.fillStyle = k.color;
      ctx.strokeStyle = '#0d0810';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx + 70, midY, 8, 0, LD.TAU);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isP ? '#22e0f0' : '#fff6e6';
      ctx.font = LD.font(17);
      ctx.fillText(k.name + (isP ? ' (YOU)' : ''), tx + 86, midY);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#fff6e6';
      ctx.font = LD.font(17);
      ctx.fillText(LD.fmtTime(k.finishTime || R.t), tx + tw - 140, midY);

      const bl = k.lapTimes && k.lapTimes.length ? Math.min.apply(null, k.lapTimes) : 0;
      ctx.fillStyle = 'rgba(255,246,230,0.72)';
      ctx.font = LD.font(15);
      ctx.fillText(bl > 0 ? LD.fmtTime(bl) : '--:--.--', tx + tw - 12, midY);

      ry += rowH;
    });

    addButton(ctx, 'restart', 'RACE AGAIN  [ENTER]', cx - 145, y + cardH - 72, 290, 50, true);
  }

  H.draw = function (ctx) {
    const R = LD.race;
    H.buttons.length = 0;

    if (R.phase === 'title') {
      drawMinimap(ctx, R);
      drawTitleOverlay(ctx);
      drawControlsStrip(ctx);
      return;
    }

    if (R.phase === 'finish') {
      drawFinishOverlay(ctx, R);
      return;
    }

    // Active race / countdown / paused HUD
    drawTopLeft(ctx, R);
    drawItemSlot(ctx, R);
    drawMinimap(ctx, R);
    drawSpeedometer(ctx, R);
    drawControlsStrip(ctx);
    drawCallouts(ctx, R);

    if (R.phase === 'paused') {
      drawPauseOverlay(ctx);
    }
  };
})();
