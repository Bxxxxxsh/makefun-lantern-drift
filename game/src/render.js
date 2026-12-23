// render.js — 2D world renderer: camera, pre-rendered night-market world,
// skid marks, item boxes, dumpling slicks, karts, firecrackers, overhead
// lantern strings & banners, particles and screen-space speed lines.
(function () {
  'use strict';
  const LD = window.LD;
  const RN = (LD.render = {});

  function drawItemBox(ctx, b, t) {
    if (!b.alive) return;
    const bob = Math.sin(t * 4.2 + b.phase) * 3.5;
    const sc = b.spawn > 0 ? LD.easeOut(1 - b.spawn / 0.4) : 1;
    const r = LD.items.BOX_R * sc;
    if (r < 1) return;

    ctx.save();
    ctx.translate(b.x, b.y);

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 10, r * 0.9, r * 0.45, 0, 0, LD.TAU);
    ctx.fill();

    // Soft warm glow
    ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(0, bob, 2, 0, bob, r * 2.1);
    gr.addColorStop(0, 'rgba(255,207,90,0.48)');
    gr.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(0, bob, r * 2.1, 0, LD.TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    // Lantern-box body
    ctx.translate(0, bob);
    ctx.rotate(Math.sin(t * 2.5 + b.phase) * 0.14);
    ctx.fillStyle = '#d8323a';
    ctx.strokeStyle = '#ffcf5a';
    ctx.lineWidth = 3;
    LD.roundRect(ctx, -r, -r, r * 2, r * 2, 7);
    ctx.fill();
    ctx.stroke();

    // Inner gold sheen
    ctx.fillStyle = 'rgba(255,230,150,0.22)';
    LD.roundRect(ctx, -r + 4, -r + 4, r * 2 - 8, r - 4, 4);
    ctx.fill();

    // Crisp "?" emblem
    ctx.fillStyle = '#fff6d6';
    ctx.font = LD.font(Math.round(r * 1.25));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);

    ctx.restore();
  }

  function drawSlick(ctx, h, t) {
    ctx.save();
    ctx.translate(h.x, h.y);

    // Readable pulsing warning ring before karts hit it
    const pulse = 0.5 + 0.5 * Math.sin(t * 7 + h.born);
    ctx.strokeStyle = 'rgba(255,217,46,' + (0.35 + 0.35 * pulse).toFixed(2) + ')';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, h.r + 4 + pulse * 3, 0, LD.TAU);
    ctx.stroke();
    ctx.setLineDash([]);

    // Golden-amber oil puddle
    ctx.rotate(h.rot);
    ctx.fillStyle = 'rgba(175,115,24,0.88)';
    ctx.beginPath();
    ctx.ellipse(0, 0, h.r * 1.05, h.r * 0.8, 0.2, 0, LD.TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,210,90,0.45)';
    ctx.beginPath();
    ctx.ellipse(-5, -4, h.r * 0.55, h.r * 0.34, -0.3, 0, LD.TAU);
    ctx.fill();

    // Three spilled steamed dumplings
    const dumps = [[-8, -5, 0.4], [8, -2, -0.5], [-1, 8, 1.1]];
    for (const [dx, dy, dr] of dumps) {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(dr);
      ctx.fillStyle = '#fff3d6';
      ctx.strokeStyle = '#9c7848';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 7.5, 5.2, 0, 0, LD.TAU);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#c9a670';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-4, -1); ctx.lineTo(4, -1);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawRocket(ctx, r, t) {
    // Target lock-on reticle so players read the firecracker before impact
    if (r.target && !r.target.finished) {
      const tg = r.target;
      const pulse = 0.5 + 0.5 * Math.sin(t * 16);
      ctx.save();
      ctx.translate(tg.x, tg.y);
      ctx.rotate(t * 3.2);
      ctx.strokeStyle = pulse > 0.5 ? '#ff3b30' : '#ffcf5a';
      ctx.lineWidth = 3;
      const rad = 28 + pulse * 5;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(0, 0, rad, a - 0.35, a + 0.35);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.h);

    // Glow halo
    ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(-8, 0, 2, -4, 0, 28);
    gr.addColorStop(0, 'rgba(255,190,60,0.85)');
    gr.addColorStop(1, 'rgba(255,60,30,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(-4, 0, 28, 0, LD.TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    // Firecracker body
    ctx.fillStyle = '#e52b2b';
    ctx.strokeStyle = '#1a0a0c';
    ctx.lineWidth = 2;
    LD.roundRect(ctx, -14, -6, 24, 12, 4);
    ctx.fill();
    ctx.stroke();

    // Gold bands & pointed nose
    ctx.fillStyle = '#ffcf5a';
    ctx.fillRect(-8, -5.5, 4, 11);
    ctx.fillRect(2, -5.5, 4, 11);
    ctx.beginPath();
    ctx.moveTo(10, -6);
    ctx.lineTo(19, 0);
    ctx.lineTo(10, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tail flame
    ctx.fillStyle = '#fff3a0';
    ctx.beginPath();
    ctx.moveTo(-14, -4);
    ctx.lineTo(-24 - Math.sin(t * 40) * 4, 0);
    ctx.lineTo(-14, 4);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawKart(ctx, k, t) {
    const hopScale = k.hop > 0 ? 1 + Math.sin((k.hop / 0.18) * Math.PI) * 0.16 : 1;
    // Spin rotates exactly once (2*PI) over SPIN_T
    const spinAng = k.spin > 0 ? (1 - k.spin / LD.karts.SPIN_T) * LD.TAU * k.spinDir : 0;
    const invBlink = k.invuln > 0 && Math.floor(t * 16) % 2 === 0;

    ctx.save();
    ctx.translate(k.x, k.y);

    // Subtle ground highlight ring for the player kart
    if (k.isPlayer) {
      ctx.strokeStyle = 'rgba(34,224,240,0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0, LD.TAU);
      ctx.stroke();
    }

    // Drift tier charge aura under rear tires
    if (k.drifting && k.driftTier > 0) {
      const col = LD.karts.TIER_COLORS[k.driftTier - 1];
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.28 + 0.1 * k.driftTier;
      ctx.beginPath();
      ctx.arc(0, 0, 24 + k.driftTier * 3, 0, LD.TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.save();
    ctx.scale(hopScale, hopScale);
    ctx.rotate(k.h + k.visYaw + spinAng);

    if (invBlink) ctx.globalAlpha = 0.65;

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 22, 14, 0, 0, LD.TAU);
    ctx.fill();

    // Exhaust pipes
    ctx.fillStyle = k.boost > 0 ? '#ff9c33' : '#6c6878';
    ctx.strokeStyle = '#0d0810';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-21, -8, 7, 4);
    ctx.strokeRect(-21, -8, 7, 4);
    ctx.fillRect(-21, 4, 7, 4);
    ctx.strokeRect(-21, 4, 7, 4);

    // 4 tires (rear wider)
    ctx.fillStyle = '#18141c';
    LD.roundRect(ctx, -16, -15, 11, 6, 2); ctx.fill();
    LD.roundRect(ctx, -16, 9, 11, 6, 2); ctx.fill();
    LD.roundRect(ctx, 6, -14, 10, 5, 2); ctx.fill();
    LD.roundRect(ctx, 6, 9, 10, 5, 2); ctx.fill();

    // Kart chassis body
    ctx.fillStyle = k.color;
    ctx.strokeStyle = '#0d0810';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(21, -5);
    ctx.quadraticCurveTo(24, 0, 21, 5);
    ctx.lineTo(10, 11);
    ctx.lineTo(-14, 11);
    ctx.quadraticCurveTo(-19, 10, -19, 5);
    ctx.lineTo(-19, -5);
    ctx.quadraticCurveTo(-19, -10, -14, -11);
    ctx.lineTo(10, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Trim racing stripe & sidepods
    ctx.fillStyle = k.trim;
    ctx.fillRect(-14, -3.5, 31, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(-10, -1.5, 25, 3);

    // Cockpit + driver helmet
    ctx.fillStyle = '#1a1220';
    ctx.beginPath();
    ctx.ellipse(-3, 0, 8, 6.5, 0, 0, LD.TAU);
    ctx.fill();

    ctx.fillStyle = k.helmet;
    ctx.strokeStyle = '#0d0810';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-1, 0, 6.8, 0, LD.TAU);
    ctx.fill();
    ctx.stroke();

    // Helmet visor
    ctx.fillStyle = '#141824';
    ctx.beginPath();
    ctx.arc(2.5, 0, 4.2, -0.75, 0.75);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.restore();

    // Lantern Shield dome + 3 orbiting glowing mini-lanterns
    if (k.shield > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 8);
      ctx.fillStyle = 'rgba(255,200,80,0.18)';
      ctx.strokeStyle = 'rgba(255,207,90,' + (0.65 + 0.3 * pulse).toFixed(2) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, LD.TAU);
      ctx.fill();
      ctx.stroke();

      for (let i = 0; i < 3; i++) {
        const a = t * 4.5 + (i * LD.TAU) / 3;
        const lx = Math.cos(a) * 28;
        const ly = Math.sin(a) * 28;
        ctx.fillStyle = '#ff4436';
        ctx.strokeStyle = '#ffcf5a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(lx, ly, 5, 0, LD.TAU);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Stun orbiting stars
    if (k.stun > 0) {
      for (let i = 0; i < 3; i++) {
        const a = t * 8 + (i * LD.TAU) / 3;
        ctx.fillStyle = i % 2 === 0 ? '#ffd92e' : '#ffffff';
        LD.starPath(ctx, Math.cos(a) * 18, Math.sin(a) * 14 - 10, 6, 5);
        ctx.fill();
      }
    }

    // Compact readable name tag above kart
    const label = k.isPlayer ? 'YOU' : k.name;
    ctx.font = LD.font(11);
    const tw = ctx.measureText(label).width;
    const pw = tw + 10;
    ctx.fillStyle = 'rgba(14,8,20,0.72)';
    LD.roundRect(ctx, -pw / 2, -34, pw, 16, 4);
    ctx.fill();
    ctx.fillStyle = k.isPlayer ? '#22e0f0' : k.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -26);

    ctx.restore();
  }

  function drawOverheadLanterns(ctx, view, t) {
    const T = LD.track;
    const margin = 950;
    for (const s of T.strings) {
      const mx = (s.ax + s.bx) * 0.5;
      const my = (s.ay + s.by) * 0.5;
      if (Math.abs(mx - view.x) > margin || Math.abs(my - view.y) > margin * 0.7) continue;

      // Wire
      ctx.strokeStyle = 'rgba(20,12,24,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.ax, s.ay);
      ctx.lineTo(s.bx, s.by);
      ctx.stroke();

      // Lanterns along the string
      const count = s.alley ? 4 : 7;
      for (let i = 1; i <= count; i++) {
        const f = i / (count + 1);
        const sway = Math.sin(t * 2.2 + i * 1.1 + s.ax * 0.01) * 3;
        const lx = LD.lerp(s.ax, s.bx, f) + sway;
        const ly = LD.lerp(s.ay, s.by, f);
        const isGold = i % 2 === 0;

        // Warm halo
        ctx.globalCompositeOperation = 'lighter';
        const gr = ctx.createRadialGradient(lx, ly, 2, lx, ly, 30);
        gr.addColorStop(0, isGold ? 'rgba(255,207,90,0.45)' : 'rgba(255,75,55,0.45)');
        gr.addColorStop(1, 'rgba(255,100,40,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(lx, ly, 30, 0, LD.TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';

        // Paper lantern body
        ctx.fillStyle = isGold ? '#ffcf5a' : '#ff4436';
        ctx.strokeStyle = '#3a120e';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(lx, ly, 8, 6.5, 0, 0, LD.TAU);
        ctx.fill();
        ctx.stroke();

        // Gold caps
        ctx.fillStyle = '#ffe599';
        ctx.fillRect(lx - 3, ly - 7, 6, 2);
        ctx.fillRect(lx - 3, ly + 5, 6, 2);
      }
    }
  }

  function drawOverheadBanners(ctx, view) {
    const T = LD.track;
    const margin = 950;
    for (const b of T.banners) {
      const p = T.pointAt(b.s, 0);
      if (Math.abs(p.x - view.x) > margin || Math.abs(p.y - view.y) > margin * 0.7) continue;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.ang + Math.PI / 2);

      const span = T.HW + T.SW + 12;
      // Arch posts
      ctx.fillStyle = '#24141c';
      ctx.fillRect(-span - 8, -10, 16, 20);
      ctx.fillRect(span - 8, -10, 16, 20);

      // Banner shadow
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(-span, -12, span * 2, 30);

      // Crimson & gold banner cloth
      ctx.fillStyle = '#9e1b24';
      ctx.strokeStyle = '#ffcf5a';
      ctx.lineWidth = 3;
      LD.roundRect(ctx, -span + 4, -15, (span - 4) * 2, 28, 5);
      ctx.fill();
      ctx.stroke();

      // Banner text
      ctx.fillStyle = '#fff5dc';
      ctx.font = LD.font(15);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.text, 0, -1);

      ctx.restore();
    }
  }

  function drawSpeedLines(ctx) {
    const lines = LD.fx.lines;
    if (!lines.length) return;
    const cx = LD.W * 0.5;
    const cy = LD.H * 0.5;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of lines) {
      const ca = Math.cos(l.a), sa = Math.sin(l.a);
      ctx.strokeStyle = 'rgba(255,236,190,' + (l.alpha * Math.min(1, l.t / 0.12)).toFixed(3) + ')';
      ctx.lineWidth = l.w;
      ctx.beginPath();
      ctx.moveTo(cx + ca * l.r0, cy + sa * l.r0);
      ctx.lineTo(cx + ca * (l.r0 + l.len), cy + sa * (l.r0 + l.len));
      ctx.stroke();
    }
    ctx.restore();
  }

  RN.draw = function (ctx) {
    const R = LD.race;
    const cam = R.cam;
    const W = LD.W, H = LD.H;
    const t = R.t || 0;

    ctx.fillStyle = LD.PAL.roofBase;
    ctx.fillRect(0, 0, W, H);

    // Deterministic subtle screen shake
    const sx = cam.shake > 0.2 ? Math.sin(t * 73) * cam.shake : 0;
    const sy = cam.shake > 0.2 ? Math.cos(t * 61) * cam.shake : 0;

    ctx.save();
    ctx.translate(W * 0.5 + sx, H * 0.5 + sy);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    // 1. Pre-rendered night-market world (clipped to visible region for performance)
    const world = LD.scenery.world;
    if (world) {
      const halfW = (W * 0.5) / cam.zoom + 32;
      const halfH = (H * 0.5) / cam.zoom + 32;
      const rx = LD.clamp(Math.floor(cam.x - halfW), 0, world.width);
      const ry = LD.clamp(Math.floor(cam.y - halfH), 0, world.height);
      const rw = LD.clamp(Math.ceil(cam.x + halfW) - rx, 0, world.width - rx);
      const rh = LD.clamp(Math.ceil(cam.y + halfH) - ry, 0, world.height - ry);
      if (rw > 0 && rh > 0) {
        ctx.drawImage(world, rx, ry, rw, rh, rx, ry, rw, rh);
      }
    }

    // 2. Skid marks
    LD.fx.drawGround(ctx);

    // 3. Dumpling slicks
    for (const h of LD.items.hazards) drawSlick(ctx, h, t);

    // 4. Item boxes
    for (const b of LD.items.boxes) drawItemBox(ctx, b, t);

    // 5. Karts (draw AI first, player on top so player is always crisp)
    for (const k of R.karts) {
      if (!k.isPlayer) drawKart(ctx, k, t);
    }
    if (R.player) drawKart(ctx, R.player, t);

    // 6. Firecracker rockets
    for (const r of LD.items.rockets) drawRocket(ctx, r, t);

    // 7. Particles (sparks, flames, smoke, steam, confetti, floating text)
    LD.fx.draw(ctx);

    // 8. Overhead night-market lanterns & festival banners
    drawOverheadLanterns(ctx, cam, t);
    drawOverheadBanners(ctx, cam);

    ctx.restore();

    // 9. Screen-space speed lines & warm dusk vignette
    drawSpeedLines(ctx);
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, H * 0.36, W * 0.5, H * 0.5, W * 0.65);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(12,6,18,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  };
})();
