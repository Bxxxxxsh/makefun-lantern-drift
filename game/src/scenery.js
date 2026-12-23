// scenery.js — night-market dressing: rooftops, plazas, food stalls, tables,
// glow pools, kerbs, start line; pre-rendered once into a world canvas + minimap.
(function () {
  'use strict';
  const LD = window.LD;
  const SC = (LD.scenery = {});

  const STALL_KINDS = [
    { label: 'NOODLES', a: '#c62828', b: '#f5e6c8', steam: true },
    { label: 'SKEWERS', a: '#e0782a', b: '#3a2416', steam: true },
    { label: 'BUBBLE TEA', a: '#22a89b', b: '#f2efe4' },
    { label: 'BAO', a: '#f2b632', b: '#a3262a', steam: true },
    { label: 'MOCHI', a: '#f48fb1', b: '#fff3f6' },
    { label: 'LANTERNS', a: '#7b3fa0', b: '#ffcf5a' },
    { label: 'DUMPLINGS', a: '#1f7a5a', b: '#f5e6c8', steam: true },
    { label: 'SWEETS', a: '#3a6fd8', b: '#ffe7a3' },
    { label: 'TEA EGGS', a: '#8a4b2a', b: '#f6d9a8', steam: true },
    { label: 'FRUIT', a: '#d43d6e', b: '#fff0c2' },
  ];
  const PEOPLE = ['#e8b07a', '#c98a5a', '#f2c89a', '#a86c45', '#7d4f33'];
  const CLOTHES = ['#d94f4f', '#4f7fd9', '#e0c04a', '#5fbf7a', '#b46ad9', '#e88a3a', '#e6e0d2', '#3a3a48'];

  function polyPath(ctx, pts, closed) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    if (closed) ctx.closePath();
  }
  function offsetPts(lat, useRace) {
    return LD.track.S.map((p) => {
      const l = useRace ? p.race : lat;
      return { x: p.x + p.nx * l, y: p.y + p.ny * l };
    });
  }

  SC.build = function () {
    const T = LD.track;
    const rnd = LD.makeRng(4242);
    SC.rnd = rnd;
    SC.stalls = [];
    SC.tables = [];
    SC.people = [];
    SC.steam = [];
    SC.glows = [];
    const WALL = T.HW + T.SW;
    const free = (x, y, clearTrack, clearAlley) => {
      if (x < 60 || y < 60 || x > T.WORLD_W - 60 || y > T.WORLD_H - 60) return false;
      if (T.nearest(x, y, null, true).d < clearTrack) return false;
      if (T.nearestAlley(x, y).d < clearAlley) return false;
      return true;
    };
    let kindIdx = 0;
    for (let s = 30; s < T.L; s += 112) {
      for (const side of [-1, 1]) {
        const p = T.pointAt(s + side * 20, side * (WALL + 40));
        if (!free(p.x, p.y, WALL + 34, T.AW + 62)) continue;
        if (SC.stalls.some((q) => LD.dist2(q.x, q.y, p.x, p.y) < 98 * 98)) continue;
        const kind = STALL_KINDS[kindIdx++ % STALL_KINDS.length];
        const rot = side > 0 ? p.ang : p.ang + Math.PI;
        const st = { x: p.x, y: p.y, rot, kind, w: 96, d: 62, side };
        SC.stalls.push(st);
        const f = T.pointAt(s + side * 20, side * (WALL - 6));
        SC.glows.push({ x: f.x, y: f.y, r: 150, c: kind.a });
        if (kind.steam) {
          const b = T.pointAt(s + side * 20, side * (WALL + 52));
          SC.steam.push({ x: b.x, y: b.y });
        }
      }
    }
    // alley edges: small crates/stalls
    const A = T.alley;
    SC.alleyStalls = [];
    for (let d = 120; d < A.len - 120; d += 95) {
      for (const side of [-1, 1]) {
        const p = T.alleyPointAt(d, side * (T.AW + 26));
        if (T.nearest(p.x, p.y, null, true).d < WALL + 30) continue;
        SC.alleyStalls.push({ x: p.x, y: p.y, rot: p.ang + (side > 0 ? 0 : Math.PI), kind: STALL_KINDS[(kindIdx++) % STALL_KINDS.length] });
      }
    }
    // tables, umbrellas and crowds in the plaza behind the stalls
    for (let y = 40; y < T.WORLD_H; y += 70) {
      for (let x = 40; x < T.WORLD_W; x += 70) {
        const px = x + (rnd() - 0.5) * 40, py = y + (rnd() - 0.5) * 40;
        const d = T.nearest(px, py, null, true).d;
        if (d < WALL + 92 || d > WALL + 175) continue;
        if (T.nearestAlley(px, py).d < T.AW + 50) continue;
        if (SC.stalls.some((q) => LD.dist2(q.x, q.y, px, py) < 70 * 70)) continue;
        const r = rnd();
        if (r < 0.42) SC.tables.push({ x: px, y: py, umb: rnd() < 0.55, c: STALL_KINDS[Math.floor(rnd() * STALL_KINDS.length)].a, rot: rnd() * LD.TAU });
        else if (r < 0.9) {
          const n = 2 + Math.floor(rnd() * 4);
          for (let i = 0; i < n; i++) SC.people.push({ x: px + (rnd() - 0.5) * 46, y: py + (rnd() - 0.5) * 46, skin: PEOPLE[Math.floor(rnd() * PEOPLE.length)], cloth: CLOTHES[Math.floor(rnd() * CLOTHES.length)] });
        }
      }
    }
    // spectators lining the sidewalk wall between stalls
    for (let s = 0; s < T.L; s += 34) {
      for (const side of [-1, 1]) {
        if (rnd() < 0.45) continue;
        const p = T.pointAt(s, side * (WALL + 10 + rnd() * 8));
        if (T.nearest(p.x, p.y, null, true).d < WALL + 6) continue;
        if (T.nearestAlley(p.x, p.y).d < T.AW + 30) continue;
        if (SC.stalls.some((q) => LD.dist2(q.x, q.y, p.x, p.y) < 56 * 56)) continue;
        SC.people.push({ x: p.x, y: p.y, skin: PEOPLE[Math.floor(rnd() * PEOPLE.length)], cloth: CLOTHES[Math.floor(rnd() * CLOTHES.length)] });
      }
    }
    return SC;
  };

  function drawRooftops(ctx, rnd, W, H) {
    ctx.fillStyle = LD.PAL.roofBase;
    ctx.fillRect(0, 0, W, H);
    const cols = ['#2a1d30', '#2f2236', '#261a2b', '#352531', '#2b2233', '#3b2a35', '#232031'];
    for (let y = 0; y < H; y += 170) {
      for (let x = 0; x < W; x += 200) {
        const ix = 8 + rnd() * 14, iy = 8 + rnd() * 14;
        const w = 200 - ix - 6 - rnd() * 16, h = 170 - iy - 6 - rnd() * 16;
        const X = x + ix, Y = y + iy;
        ctx.fillStyle = cols[Math.floor(rnd() * cols.length)];
        ctx.fillRect(X, Y, w, h);
        ctx.fillStyle = 'rgba(255,220,200,0.05)';
        ctx.fillRect(X, Y, w, 4);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(X, Y + h - 6, w, 6);
        if (rnd() < 0.6) {
          ctx.fillStyle = 'rgba(120,110,130,0.35)';
          ctx.fillRect(X + 14 + rnd() * (w - 50), Y + 14 + rnd() * (h - 50), 26, 18);
        }
        if (rnd() < 0.4) {
          ctx.fillStyle = 'rgba(90,80,100,0.6)';
          ctx.beginPath();
          ctx.arc(X + w - 30, Y + 30, 13, 0, LD.TAU);
          ctx.fill();
        }
        if (rnd() < 0.35) {
          ctx.fillStyle = 'rgba(255,190,110,0.25)';
          ctx.fillRect(X + 20 + rnd() * (w - 60), Y + h * 0.5, 22, 12);
        }
      }
    }
  }

  function drawStall(ctx, st, small) {
    const w = small ? 60 : st.w, d = small ? 40 : st.d;
    const k = st.kind;
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(st.rot);
    // shadow + counter (front faces -y, toward the street)
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(-w / 2 + 5, -d / 2 + 6, w, d);
    ctx.fillStyle = '#4a2e1e';
    ctx.fillRect(-w / 2, -d / 2, w, d);
    // striped awning
    const stripes = small ? 5 : 8;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? k.a : k.b;
      ctx.fillRect(-w / 2 + i * sw, -d / 2 + 4, sw + 0.5, d - 8);
    }
    // scalloped front edge
    ctx.fillStyle = k.a;
    for (let i = 0; i < stripes; i++) {
      ctx.beginPath();
      ctx.arc(-w / 2 + i * sw + sw / 2, -d / 2 + 4, sw / 2, Math.PI, 0);
      ctx.fill();
    }
    // ridge shading
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(-w / 2, 0, w, d / 2 - 4);
    if (!small) {
      // sign board
      ctx.fillStyle = '#1a0f12';
      LD.roundRect(ctx, -w / 2 + 10, -6, w - 20, 18, 4);
      ctx.fill();
      ctx.fillStyle = LD.PAL.gold;
      ctx.font = LD.font(11);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(k.label, 0, 3);
    }
    ctx.restore();
  }

  function drawPerson(ctx, p) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(p.x + 2, p.y + 3, 7, 0, LD.TAU);
    ctx.fill();
    ctx.fillStyle = p.cloth;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 8, 6, 0, 0, LD.TAU);
    ctx.fill();
    ctx.fillStyle = '#1b1210';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 1, 4.2, 0, LD.TAU);
    ctx.fill();
  }

  function drawTable(ctx, t) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(t.x + 3, t.y + 4, t.umb ? 26 : 14, 0, LD.TAU);
    ctx.fill();
    if (t.umb) {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? t.c : '#f4ead6';
        ctx.beginPath();
        ctx.moveTo(t.x, t.y);
        ctx.arc(t.x, t.y, 24, t.rot + (i * LD.TAU) / 8, t.rot + ((i + 1) * LD.TAU) / 8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#2a1a10';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 3, 0, LD.TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = '#7a5236';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 12, 0, LD.TAU);
      ctx.fill();
      ctx.fillStyle = '#c9a070';
      for (let i = 0; i < 4; i++) {
        const a = t.rot + (i * LD.TAU) / 4;
        ctx.beginPath();
        ctx.arc(t.x + Math.cos(a) * 19, t.y + Math.sin(a) * 19, 5, 0, LD.TAU);
        ctx.fill();
      }
    }
  }

  function drawCrate(ctx, x, y, r, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(-r + 4, -r + 5, r * 2, r * 2);
    ctx.fillStyle = '#a86a32';
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.strokeStyle = '#5a3414';
    ctx.lineWidth = 3;
    ctx.strokeRect(-r + 1.5, -r + 1.5, r * 2 - 3, r * 2 - 3);
    ctx.beginPath();
    ctx.moveTo(-r, -r);
    ctx.lineTo(r, r);
    ctx.moveTo(r, -r);
    ctx.lineTo(-r, r);
    ctx.stroke();
    // cabbages / oranges on top
    ctx.fillStyle = '#ff9f2e';
    ctx.beginPath();
    ctx.arc(-4, -3, 4, 0, LD.TAU);
    ctx.arc(4, 3, 4, 0, LD.TAU);
    ctx.fill();
    ctx.restore();
  }
  SC.drawCrate = drawCrate;

  SC.prerender = function () {
    const T = LD.track, P = LD.PAL;
    const W = T.WORLD_W, H = T.WORLD_H;
    const c = LD.makeCanvas(W, H);
    const ctx = c.getContext('2d');
    const rnd = LD.makeRng(777);
    const WALL = T.HW + T.SW;
    const center = T.S;
    const A = T.alley;

    drawRooftops(ctx, rnd, W, H);

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // market plazas along the street and the alley
    ctx.strokeStyle = '#1a1220';
    ctx.lineWidth = 2 * (WALL + 190);
    polyPath(ctx, center, true);
    ctx.stroke();
    ctx.strokeStyle = P.plaza;
    ctx.lineWidth = 2 * (WALL + 176);
    polyPath(ctx, center, true);
    ctx.stroke();
    ctx.strokeStyle = P.plaza;
    ctx.lineWidth = 2 * (T.AW + 64);
    polyPath(ctx, A.P, false);
    ctx.stroke();
    // plaza tiles
    ctx.strokeStyle = 'rgba(255,230,200,0.035)';
    ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 48) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // warm light pools spilling from the stalls
    ctx.globalCompositeOperation = 'lighter';
    SC.glows.forEach((g, i) => {
      const gr = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.r);
      const warm = i % 5 === 3 ? 'rgba(80,200,220,' : i % 7 === 5 ? 'rgba(255,90,170,' : 'rgba(255,150,60,';
      gr.addColorStop(0, warm + '0.30)');
      gr.addColorStop(1, warm + '0)');
      ctx.fillStyle = gr;
      ctx.fillRect(g.x - g.r, g.y - g.r, g.r * 2, g.r * 2);
    });
    ctx.globalCompositeOperation = 'source-over';

    for (const t of SC.tables) drawTable(ctx, t);
    for (const p of SC.people) drawPerson(ctx, p);

    // alley: dark walls, cobbles
    ctx.strokeStyle = P.curb;
    ctx.lineWidth = 2 * T.AW + 14;
    polyPath(ctx, A.P, false);
    ctx.stroke();
    ctx.strokeStyle = P.alley;
    ctx.lineWidth = 2 * T.AW;
    polyPath(ctx, A.P, false);
    ctx.stroke();
    for (let d = 0; d < A.len; d += 9) {
      for (let l = -T.AW + 5; l < T.AW - 4; l += 11) {
        const p = T.alleyPointAt(d, l + (Math.floor(d / 9) % 2 ? 5 : 0));
        ctx.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.22)' : 'rgba(255,220,180,0.08)';
        ctx.fillRect(p.x - 3.5, p.y - 3.5, 7, 7);
      }
    }
    // painted arrow at the alley mouth
    ctx.fillStyle = 'rgba(255,207,90,0.55)';
    for (const dd of [210, 330]) {
      const p = T.alleyPointAt(dd, 0);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.ang);
      ctx.beginPath();
      ctx.moveTo(18, 0); ctx.lineTo(-6, -14); ctx.lineTo(-6, -6); ctx.lineTo(-18, -6);
      ctx.lineTo(-18, 6); ctx.lineTo(-6, 6); ctx.lineTo(-6, 14); ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // sidewalk run-off with curb shadow
    ctx.strokeStyle = P.curb;
    ctx.lineWidth = 2 * WALL + 14;
    polyPath(ctx, center, true);
    ctx.stroke();
    ctx.strokeStyle = P.side;
    ctx.lineWidth = 2 * WALL;
    polyPath(ctx, center, true);
    ctx.stroke();
    // reconnect the alley mouth through the curb
    ctx.strokeStyle = P.side;
    ctx.lineWidth = 2 * T.AW;
    ctx.beginPath();
    for (let d = 0; d <= 340; d += 12) {
      const p = T.alleyPointAt(d, 0);
      if (d === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.beginPath();
    for (let d = A.len - 340; d <= A.len; d += 12) {
      const p = T.alleyPointAt(d, 0);
      if (d === A.len - 340) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    // sidewalk paving joints
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i < T.N; i += 2) {
      const p = center[i];
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(p.x + p.nx * side * (T.HW + 4), p.y + p.ny * side * (T.HW + 4));
        ctx.lineTo(p.x + p.nx * side * WALL, p.y + p.ny * side * WALL);
        ctx.stroke();
      }
    }

    // road
    ctx.strokeStyle = P.road;
    ctx.lineWidth = 2 * T.HW;
    polyPath(ctx, center, true);
    ctx.stroke();
    for (let i = 0; i < 9000; i++) {
      const p = center[Math.floor(rnd() * T.N)];
      const l = (rnd() * 2 - 1) * (T.HW - 4);
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.16)';
      ctx.fillRect(p.x + p.nx * l + (rnd() - 0.5) * 12, p.y + p.ny * l + (rnd() - 0.5) * 12, 3, 3);
    }
    // rubbered-in racing groove
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 46;
    polyPath(ctx, offsetPts(0, true), true);
    ctx.stroke();
    // centre dashes
    ctx.strokeStyle = 'rgba(255,236,200,0.22)';
    ctx.lineWidth = 4;
    ctx.setLineDash([34, 46]);
    polyPath(ctx, center, true);
    ctx.stroke();
    ctx.setLineDash([]);
    // edge lines
    ctx.strokeStyle = P.edge;
    ctx.lineWidth = 4;
    polyPath(ctx, offsetPts(T.HW - 3), true);
    ctx.stroke();
    polyPath(ctx, offsetPts(-(T.HW - 3)), true);
    ctx.stroke();
    // kerbs on every bend (red/cream)
    for (let i = 0; i < T.N; i++) {
      const p = center[i], q = center[(i + 1) % T.N];
      if (Math.abs(p.ks) < 0.0011) continue;
      const col = Math.floor(i / 2) % 2 ? P.kerbA : P.kerbB;
      ctx.fillStyle = col;
      for (const side of [-1, 1]) {
        const a = T.HW - T.KERB, b = T.HW + 2;
        ctx.beginPath();
        ctx.moveTo(p.x + p.nx * side * a, p.y + p.ny * side * a);
        ctx.lineTo(q.x + q.nx * side * a, q.y + q.ny * side * a);
        ctx.lineTo(q.x + q.nx * side * b, q.y + q.ny * side * b);
        ctx.lineTo(p.x + p.nx * side * b, p.y + p.ny * side * b);
        ctx.closePath();
        ctx.fill();
      }
    }

    // start / finish chequers + grid boxes + painted title
    const s0 = center[0];
    ctx.save();
    ctx.translate(s0.x, s0.y);
    ctx.rotate(s0.ang);
    const sq = (2 * T.HW) / 16;
    for (let r = 0; r < 3; r++) {
      for (let j = 0; j < 16; j++) {
        ctx.fillStyle = (r + j) % 2 ? '#111' : '#f8f4ea';
        ctx.fillRect(-sq * 1.5 + r * sq, -T.HW + j * sq, sq, sq);
      }
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(248,244,234,0.8)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const g = T.gridSlot(i);
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.h);
      ctx.beginPath();
      ctx.moveTo(28, -20); ctx.lineTo(34, -20); ctx.lineTo(34, 20); ctx.lineTo(28, 20);
      ctx.stroke();
      ctx.fillStyle = 'rgba(248,244,234,0.5)';
      ctx.font = LD.font(13);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.save();
      ctx.translate(-32, 0);
      ctx.rotate(Math.PI / 2);
      ctx.fillText(String(i + 1), 0, 0);
      ctx.restore();
      ctx.restore();
    }
    const tp = T.pointAt(T.L - 520, 0);
    ctx.save();
    ctx.translate(tp.x, tp.y);
    ctx.rotate(tp.ang);
    ctx.fillStyle = 'rgba(255,207,90,0.2)';
    ctx.font = LD.font(64);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LANTERN DRIFT', 0, 0);
    ctx.restore();

    // stalls on top of the run-off edge
    for (const st of SC.stalls) drawStall(ctx, st, false);
    for (const st of SC.alleyStalls) drawStall(ctx, st, true);
    // pole bases for lantern strings
    ctx.fillStyle = '#120b0e';
    for (const s of T.strings) {
      ctx.beginPath(); ctx.arc(s.ax, s.ay, 6, 0, LD.TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(s.bx, s.by, 6, 0, LD.TAU); ctx.fill();
    }
    // alley crates (solid obstacles)
    T.crates.forEach((cr, i) => drawCrate(ctx, cr.x, cr.y, cr.r, i * 0.7));

    SC.world = c;
    buildMinimap();
    return c;
  };

  function buildMinimap() {
    const T = LD.track;
    const MW = 250, MH = 160, pad = 12;
    let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    T.S.forEach((p) => {
      minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x);
      miny = Math.min(miny, p.y); maxy = Math.max(maxy, p.y);
    });
    const sc = Math.min((MW - pad * 2) / (maxx - minx), (MH - pad * 2) / (maxy - miny));
    const ox = (MW - (maxx - minx) * sc) / 2 - minx * sc;
    const oy = (MH - (maxy - miny) * sc) / 2 - miny * sc;
    const c = LD.makeCanvas(MW, MH);
    const ctx = c.getContext('2d');
    const map = (p) => ({ x: p.x * sc + ox, y: p.y * sc + oy });
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0a0610';
    ctx.lineWidth = 12;
    polyPath(ctx, T.S.map(map), true);
    ctx.stroke();
    ctx.strokeStyle = '#efe2c6';
    ctx.lineWidth = 7;
    polyPath(ctx, T.S.map(map), true);
    ctx.stroke();
    ctx.strokeStyle = '#ffae3b';
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 4]);
    polyPath(ctx, T.alley.P.map(map), false);
    ctx.stroke();
    ctx.setLineDash([]);
    const s0 = T.S[0];
    const a = map({ x: s0.x + s0.nx * 120, y: s0.y + s0.ny * 120 }), b = map({ x: s0.x - s0.nx * 120, y: s0.y - s0.ny * 120 });
    ctx.strokeStyle = '#ff3b3b';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    SC.minimap = { canvas: c, sc, ox, oy, w: MW, h: MH };
  }
})();
