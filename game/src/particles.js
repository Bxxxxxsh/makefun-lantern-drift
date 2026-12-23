// particles.js — sparks, flames, smoke, steam, confetti, skid marks and
// screen-space speed lines. All randomness is seeded so frozen states repeat.
(function () {
  'use strict';
  const LD = window.LD;
  const P = (LD.fx = { list: [], skids: [], lines: [] });
  const MAX = 1100;

  P.reset = function (seed) {
    P.list.length = 0;
    P.skids.length = 0;
    P.lines.length = 0;
    P.rng = LD.makeRng(seed || 99);
    P.steamT = 0;
  };
  P.reset(99);

  const r = () => P.rng();

  P.emit = function (type, x, y, o) {
    if (P.list.length >= MAX) P.list.shift();
    o = o || {};
    const p = {
      type, x, y,
      vx: o.vx || 0, vy: o.vy || 0,
      life: o.life || 0.6, max: o.life || 0.6,
      size: o.size || 4, color: o.color || '#fff',
      rot: o.rot || 0, vr: o.vr || 0, grow: o.grow || 0, drag: o.drag == null ? 1.5 : o.drag,
      text: o.text || '',
    };
    P.list.push(p);
    return p;
  };

  P.burst = function (type, x, y, n, o) {
    o = o || {};
    for (let i = 0; i < n; i++) {
      const a = (o.angle != null ? o.angle : 0) + (o.spread != null ? (r() - 0.5) * o.spread : r() * LD.TAU);
      const sp = (o.speed || 200) * (0.4 + r() * 0.8);
      const col = Array.isArray(o.colors) ? o.colors[Math.floor(r() * o.colors.length)] : o.color;
      P.emit(type, x, y, {
        vx: Math.cos(a) * sp + (o.vx || 0), vy: Math.sin(a) * sp + (o.vy || 0),
        life: (o.life || 0.6) * (0.6 + r() * 0.6), size: (o.size || 4) * (0.6 + r() * 0.8),
        color: col, rot: r() * LD.TAU, vr: (r() - 0.5) * 14, grow: o.grow || 0, drag: o.drag,
      });
    }
  };

  P.boxBurst = function (x, y) {
    P.burst('shard', x, y, 14, { speed: 260, life: 0.6, size: 6, colors: ['#ffcf5a', '#ff4a3a', '#fff2c2'] });
    P.burst('spark', x, y, 16, { speed: 380, life: 0.4, size: 3, colors: ['#fff2a8', '#ffcf5a'] });
    P.emit('ring', x, y, { life: 0.45, size: 10, grow: 160, color: '#ffe08a' });
  };
  P.blast = function (x, y, rad) {
    P.emit('ring', x, y, { life: 0.5, size: 12, grow: rad * 2.2, color: '#ffb02e' });
    P.emit('ring', x, y, { life: 0.35, size: 8, grow: rad * 1.6, color: '#ffffff' });
    P.burst('flame', x, y, 26, { speed: 260, life: 0.5, size: 12, colors: ['#ff6a1f', '#ffcf3a', '#ff3b2f'] });
    P.burst('spark', x, y, 30, { speed: 520, life: 0.5, size: 3, colors: ['#fff6b0', '#ffcf5a', '#ff7a3a'] });
    P.burst('smoke', x, y, 12, { speed: 90, life: 1.1, size: 14, grow: 26, color: '#4a3a44' });
  };
  P.confetti = function (x, y, n) {
    P.burst('confetti', x, y, n || 90, { speed: 420, life: 2.2, size: 6, drag: 1.2, colors: ['#ff4a3a', '#ffcf5a', '#22e0f0', '#4fdc6a', '#ff5fb0', '#ffffff'] });
  };
  P.floatText = function (x, y, text, color) {
    P.emit('text', x, y, { vy: -60, life: 1.0, text, color: color || '#fff', drag: 0.5 });
  };

  P.skid = function (x1, y1, x2, y2, a) {
    P.skids.push({ x1, y1, x2, y2, a: a || 0.35, t: 6 });
    if (P.skids.length > 700) P.skids.shift();
  };

  // screen-space speed lines, refreshed by the sim so frozen frames stay stable
  P.updateLines = function (intensity, dt) {
    for (const l of P.lines) l.t -= dt;
    while (P.lines.length && P.lines[0].t <= 0) P.lines.shift();
    if (intensity <= 0) return;
    const n = Math.floor(intensity * 4 + r());
    for (let i = 0; i < n; i++) {
      const a = r() * LD.TAU;
      P.lines.push({ a, r0: 360 + r() * 200, len: 80 + r() * 160 * intensity, t: 0.18, w: 1 + r() * 2.5, alpha: 0.15 + 0.35 * intensity });
    }
    if (P.lines.length > 90) P.lines.splice(0, P.lines.length - 90);
  };

  P.update = function (dt, view) {
    for (let i = P.list.length - 1; i >= 0; i--) {
      const p = P.list[i];
      p.life -= dt;
      if (p.life <= 0) { P.list.splice(i, 1); continue; }
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy *= d;
      if (p.type === 'confetti') p.vy += 160 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.size += p.grow * dt;
    }
    for (let i = P.skids.length - 1; i >= 0; i--) {
      P.skids[i].t -= dt;
      if (P.skids[i].t <= 0) P.skids.splice(i, 1);
    }
    // steam from noodle and dumpling stalls near the camera
    if (view && LD.scenery.steam) {
      P.steamT += dt;
      if (P.steamT > 0.09) {
        P.steamT = 0;
        for (const s of LD.scenery.steam) {
          if (Math.abs(s.x - view.x) > 800 || Math.abs(s.y - view.y) > 520) continue;
          P.emit('steam', s.x + (r() - 0.5) * 30, s.y + (r() - 0.5) * 12, { vx: 8 + r() * 10, vy: -18 - r() * 16, life: 2.2, size: 9 + r() * 6, grow: 14, drag: 0.3, color: '#f4eee6' });
        }
      }
    }
  };

  P.drawGround = function (ctx) {
    ctx.lineCap = 'round';
    for (const s of P.skids) {
      ctx.strokeStyle = 'rgba(10,6,12,' + (s.a * Math.min(1, s.t / 2)).toFixed(3) + ')';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
  };

  P.draw = function (ctx) {
    for (const p of P.list) {
      const f = p.life / p.max;
      switch (p.type) {
        case 'spark':
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = Math.min(1, f * 1.5);
          ctx.lineWidth = p.size;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
          ctx.stroke();
          ctx.globalCompositeOperation = 'source-over';
          break;
        case 'flame':
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = p.color;
          ctx.globalAlpha = f * 0.9;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.5, p.size * (0.4 + f * 0.6)), 0, LD.TAU);
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
          break;
        case 'smoke':
        case 'dust':
          ctx.fillStyle = p.color;
          ctx.globalAlpha = f * 0.45;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, LD.TAU);
          ctx.fill();
          break;
        case 'steam':
          ctx.fillStyle = p.color;
          ctx.globalAlpha = Math.min(f, 1 - f) * 0.32;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, LD.TAU);
          ctx.fill();
          break;
        case 'confetti':
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = Math.min(1, f * 2);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          ctx.restore();
          break;
        case 'shard':
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = Math.min(1, f * 2);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
          ctx.restore();
          break;
        case 'star':
          ctx.globalAlpha = Math.min(1, f * 2);
          ctx.fillStyle = p.color;
          LD.starPath(ctx, p.x, p.y, p.size, 5);
          ctx.fill();
          break;
        case 'ring':
          ctx.globalAlpha = f;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3 + 5 * f;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1, p.size), 0, LD.TAU);
          ctx.stroke();
          break;
        case 'text':
          ctx.globalAlpha = Math.min(1, f * 2);
          ctx.font = LD.font(20);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 4;
          ctx.strokeStyle = 'rgba(0,0,0,0.8)';
          ctx.strokeText(p.text, p.x, p.y);
          ctx.fillStyle = p.color;
          ctx.fillText(p.text, p.x, p.y);
          break;
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };
})();
