// track.js — circuit geometry: spline centreline, alley shortcut, surfaces,
// nearest-point queries, checkpoints, item-box rows, grid slots, racing line.
(function () {
  'use strict';
  const LD = window.LD;
  const T = (LD.track = {});

  T.HW = 92; // half road width
  T.SW = 50; // sidewalk run-off beyond the road edge (slow), wall after that
  T.AW = 38; // half width of the alley shortcut
  T.KERB = 12;
  T.STEP = 12;
  T.CELL = 160;
  T.WORLD_W = 5100;
  T.WORLD_H = 3300;

  // Night-market street circuit (driven in this order).
  const CTRL = [
    [900, 2900], [2000, 2950], [3200, 2900], [4100, 2700], [4550, 2200], [4450, 1650],
    [4650, 1150], [4400, 600], [3700, 420], [3000, 500], [2600, 800], [2400, 1400],
    [1900, 1650], [1450, 1400], [1350, 850], [1000, 480], [500, 600], [380, 1200],
    [450, 2000], [550, 2600],
  ];
  // Lantern Alley: a narrow cut across the top of the U-bend.
  const ALLEY_CTRL = [[2780, 665], [2350, 700], [1850, 760], [1550, 690], [1180, 670]];
  const START_AT = [1500, 2925];
  const ITEM_ROWS_AT = [[2700, 2930], [4500, 1900], [3350, 440], [400, 1450]];
  const CHECKPOINTS_AT = [[4550, 2200], [3700, 420], [500, 600], [450, 2000]];
  const BANNERS = [
    { at: 95, text: 'NIGHT MARKET GRAND PRIX' },
    { atXY: [3150, 470], text: 'LANTERN DRIFT' },
    { atXY: [4520, 2050], text: 'HOT DUMPLINGS \u2022 FRESH TEA' },
  ];

  function cr(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }
  function dense(ctrl, per, closed) {
    const pts = [];
    const n = ctrl.length;
    const get = (i) => (closed ? ctrl[(i + n) % n] : ctrl[LD.clamp(i, 0, n - 1)]);
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
      for (let j = 0; j < per; j++) {
        const t = j / per;
        pts.push([cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t)]);
      }
    }
    if (!closed) pts.push([ctrl[n - 1][0], ctrl[n - 1][1]]);
    return pts;
  }
  function resample(pts, step, closed) {
    const out = [[pts[0][0], pts[0][1]]];
    let acc = 0;
    const m = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < m; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (seg < 1e-6) continue;
      let d = step - acc;
      while (d <= seg) {
        const t = d / seg;
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        d += step;
      }
      acc = seg - (d - step);
    }
    if (closed) {
      const f = out[0], l = out[out.length - 1];
      if (Math.hypot(f[0] - l[0], f[1] - l[1]) < step * 0.5) out.pop();
    } else {
      const l = out[out.length - 1], e = pts[pts.length - 1];
      if (Math.hypot(e[0] - l[0], e[1] - l[1]) > step * 0.3) out.push([e[0], e[1]]);
    }
    return out;
  }
  function smooth(arr, win, closed) {
    const n = arr.length, out = new Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0, c = 0;
      for (let j = -win; j <= win; j++) {
        let k = i + j;
        if (closed) k = (k + n) % n;
        else if (k < 0 || k >= n) continue;
        s += arr[k];
        c++;
      }
      out[i] = s / c;
    }
    return out;
  }

  T.build = function () {
    let raw = resample(dense(CTRL, 48, true), T.STEP, true);
    let bi = 0, bd = Infinity;
    raw.forEach((p, i) => {
      const d = LD.dist2(p[0], p[1], START_AT[0], START_AT[1]);
      if (d < bd) { bd = d; bi = i; }
    });
    raw = raw.slice(bi).concat(raw.slice(0, bi));
    const n = raw.length;
    const S = [];
    let s = 0;
    for (let i = 0; i < n; i++) {
      const p = raw[i], a = raw[(i - 1 + n) % n], b = raw[(i + 1) % n];
      let tx = b[0] - a[0], ty = b[1] - a[1];
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl; ty /= tl;
      S.push({ x: p[0], y: p[1], tx, ty, nx: -ty, ny: tx, s, ang: Math.atan2(ty, tx), k: 0, ks: 0, race: 0, vmax: 0 });
      s += Math.hypot(b[0] - p[0], b[1] - p[1]);
    }
    T.S = S; T.N = n; T.L = s;

    // curvature (positive = turning right on screen), racing line, corner speeds
    for (let i = 0; i < n; i++) {
      S[i].k = LD.wrapAngle(S[(i + 1) % n].ang - S[(i - 1 + n) % n].ang) / (2 * T.STEP);
    }
    const ks = smooth(S.map((p) => p.k), 10, true);
    let off = ks.map((k) => LD.clamp(k * 17000, -T.HW * 0.55, T.HW * 0.55));
    off = smooth(smooth(off, 8, true), 8, true);
    for (let i = 0; i < n; i++) {
      S[i].ks = ks[i];
      S[i].race = off[i];
      S[i].vmax = Math.min(2000, 2.35 / Math.max(1e-5, Math.abs(ks[i])));
    }

    // spatial hash of samples
    T.GC = Math.ceil(T.WORLD_W / T.CELL);
    T.GR = Math.ceil(T.WORLD_H / T.CELL);
    T.grid = [];
    for (let i = 0; i < T.GC * T.GR; i++) T.grid.push([]);
    S.forEach((p, i) => {
      const gx = LD.clamp(Math.floor(p.x / T.CELL), 0, T.GC - 1);
      const gy = LD.clamp(Math.floor(p.y / T.CELL), 0, T.GR - 1);
      T.grid[gy * T.GC + gx].push(i);
    });

    buildAlley();

    T.checkpoints = CHECKPOINTS_AT.map((p) => T.nearest(p[0], p[1], null, true).s).sort((a, b) => a - b);
    T.itemRows = ITEM_ROWS_AT.map((p) => T.nearest(p[0], p[1], null, true).s);
    T.banners = BANNERS.map((b) => ({ s: b.at != null ? b.at : T.nearest(b.atXY[0], b.atXY[1], null, true).s, text: b.text }));

    // lantern strings strung across the street
    T.strings = [];
    for (let ss = 380; ss < T.L - 300; ss += 560) {
      if (T.banners.some((b) => Math.abs(b.s - ss) < 160)) continue;
      const a = T.pointAt(ss, -(T.HW + T.SW + 8)), b = T.pointAt(ss, T.HW + T.SW + 8);
      if (T.nearestAlley(a.x, a.y).d < T.AW + 30 || T.nearestAlley(b.x, b.y).d < T.AW + 30) continue;
      T.strings.push({ s: ss, ax: a.x, ay: a.y, bx: b.x, by: b.y });
    }
    // lanterns zig-zagging over the alley
    const A = T.alley;
    for (let d = 160; d < A.len - 100; d += 230) {
      const a = T.alleyPointAt(d, -T.AW - 6), b = T.alleyPointAt(d + 60, T.AW + 6);
      T.strings.push({ s: -1, alley: true, ax: a.x, ay: a.y, bx: b.x, by: b.y });
    }
    return T;
  };

  function buildAlley() {
    const ctrl = ALLEY_CTRL.map((p) => [p[0], p[1]]);
    const e0 = T.nearest(ctrl[0][0], ctrl[0][1], null, true);
    const e1 = T.nearest(ctrl[ctrl.length - 1][0], ctrl[ctrl.length - 1][1], null, true);
    ctrl[0] = [e0.x, e0.y];
    ctrl[ctrl.length - 1] = [e1.x, e1.y];
    const raw = resample(dense(ctrl, 32, false), T.STEP, false);
    const P = [];
    let s = 0;
    let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    for (let i = 0; i < raw.length; i++) {
      const a = raw[Math.max(0, i - 1)], b = raw[Math.min(raw.length - 1, i + 1)], p = raw[i];
      let tx = b[0] - a[0], ty = b[1] - a[1];
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl; ty /= tl;
      if (i > 0) s += Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]);
      P.push({ x: p[0], y: p[1], tx, ty, nx: -ty, ny: tx, s, off: 0 });
      minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]);
      miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]);
    }
    const A = (T.alley = { P, len: s, sA: e0.s, sB: e1.s, minx, miny, maxx, maxy });
    // stacked produce crates make the alley risky: weave or bounce
    const crateDefs = [[0.3, 18], [0.47, -18], [0.72, 18]];
    T.crates = crateDefs.map(([t, lat]) => {
      const p = T.alleyPointAt(t * A.len, lat);
      return { x: p.x, y: p.y, r: 15, d: t * A.len, lat };
    });
    T.alleyBox = T.alleyPointAt(0.6 * A.len, 0);
    // AI line through the alley: dodge to the free side near each crate
    const offs = P.map((p) => {
      let o = 0;
      T.crates.forEach((c) => {
        const dd = Math.abs(p.s - c.d);
        if (dd < 130) o += -Math.sign(c.lat) * 17 * (1 - Math.max(0, dd - 50) / 80);
      });
      return o;
    });
    smooth(offs, 3, false).forEach((o, i) => (P[i].off = o));
  }

  T.newSurf = () => ({ type: 'road', m: {}, a: {}, inAlley: false });

  // nearest point on the main centreline
  T.nearest = function (x, y, out, exact) {
    out = out || {};
    const S = T.S, n = T.N;
    let best = -1, bd = Infinity;
    if (!exact) {
      const cx = Math.floor(x / T.CELL), cy = Math.floor(y / T.CELL);
      for (let r = 1; r <= 2 && best < 0; r++) {
        for (let gy = cy - r; gy <= cy + r; gy++) {
          if (gy < 0 || gy >= T.GR) continue;
          for (let gx = cx - r; gx <= cx + r; gx++) {
            if (gx < 0 || gx >= T.GC) continue;
            const cell = T.grid[gy * T.GC + gx];
            for (let q = 0; q < cell.length; q++) {
              const p = S[cell[q]];
              const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
              if (d < bd) { bd = d; best = cell[q]; }
            }
          }
        }
      }
    }
    if (best < 0) {
      for (let i = 0; i < n; i++) {
        const p = S[i];
        const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
        if (d < bd) { bd = d; best = i; }
      }
    }
    const p = S[best];
    let rx = p.x, ry = p.y, rs = p.s, rd = Math.sqrt(bd);
    for (let q = 0; q < 2; q++) {
      const j = q === 0 ? (best - 1 + n) % n : best;
      const a = S[j], b = S[(j + 1) % n];
      const ex = b.x - a.x, ey = b.y - a.y;
      const len2 = ex * ex + ey * ey;
      if (len2 < 1e-9) continue;
      const t = LD.clamp(((x - a.x) * ex + (y - a.y) * ey) / len2, 0, 1);
      const qx = a.x + ex * t, qy = a.y + ey * t;
      const d = Math.hypot(x - qx, y - qy);
      if (d < rd) { rd = d; rx = qx; ry = qy; rs = a.s + t * Math.sqrt(len2); }
    }
    out.i = best;
    out.d = rd;
    out.x = rx;
    out.y = ry;
    out.s = ((rs % T.L) + T.L) % T.L;
    out.side = (x - rx) * p.nx + (y - ry) * p.ny;
    return out;
  };

  T.nearestAlley = function (x, y, out) {
    out = out || {};
    const A = T.alley, m = T.AW + 120;
    if (x < A.minx - m || x > A.maxx + m || y < A.miny - m || y > A.maxy + m) {
      out.d = Infinity; out.t = 0; out.x = x; out.y = y;
      return out;
    }
    const P = A.P;
    let best = 0, bd = Infinity;
    for (let i = 0; i < P.length; i++) {
      const d = (P[i].x - x) * (P[i].x - x) + (P[i].y - y) * (P[i].y - y);
      if (d < bd) { bd = d; best = i; }
    }
    let rx = P[best].x, ry = P[best].y, rs = P[best].s, rd = Math.sqrt(bd);
    for (let j = Math.max(0, best - 1); j <= Math.min(P.length - 2, best); j++) {
      const a = P[j], b = P[j + 1];
      const ex = b.x - a.x, ey = b.y - a.y, len2 = ex * ex + ey * ey;
      if (len2 < 1e-9) continue;
      const t = LD.clamp(((x - a.x) * ex + (y - a.y) * ey) / len2, 0, 1);
      const qx = a.x + ex * t, qy = a.y + ey * t;
      const d = Math.hypot(x - qx, y - qy);
      if (d < rd) { rd = d; rx = qx; ry = qy; rs = a.s + t * Math.sqrt(len2); }
    }
    out.d = rd; out.x = rx; out.y = ry; out.t = rs / A.len; out.i = best;
    return out;
  };

  // Classify a world point: road | kerb | alley | side (slow) | wall
  T.surface = function (x, y, out) {
    out = out || T.newSurf();
    const m = T.nearest(x, y, out.m);
    const a = T.nearestAlley(x, y, out.a);
    let type;
    if (m.d <= T.HW - T.KERB) type = 'road';
    else if (m.d <= T.HW + 2) type = 'kerb';
    else if (a.d <= T.AW) type = 'alley';
    else if (m.d <= T.HW + T.SW) type = 'side';
    else type = 'wall';
    out.type = type;
    out.inAlley = a.d <= T.AW + 24 && m.d > T.HW + 2;
    return out;
  };

  // Lap progress (arc length) — the alley maps linearly onto the bend it skips.
  T.progressOf = function (surf) {
    if (surf.inAlley) {
      const A = T.alley;
      return A.sA + LD.clamp(surf.a.t, 0, 1) * (A.sB - A.sA);
    }
    return surf.m.s;
  };

  T.indexAt = function (s) {
    const L = T.L, S = T.S, n = T.N;
    s = ((s % L) + L) % L;
    let i = Math.min(n - 1, Math.floor(s / T.STEP));
    while (i > 0 && S[i].s > s) i--;
    while (i < n - 1 && S[i + 1].s <= s) i++;
    return i;
  };

  T.pointAt = function (s, lat) {
    const L = T.L, S = T.S, n = T.N;
    s = ((s % L) + L) % L;
    const i = T.indexAt(s);
    const a = S[i], b = S[(i + 1) % n];
    const segEnd = i === n - 1 ? L : b.s;
    const t = LD.clamp((s - a.s) / Math.max(1e-6, segEnd - a.s), 0, 1);
    const x = LD.lerp(a.x, b.x, t), y = LD.lerp(a.y, b.y, t);
    const ang = a.ang + LD.wrapAngle(b.ang - a.ang) * t;
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    const race = LD.lerp(a.race, b.race, t);
    lat = lat || 0;
    return { x: x + nx * lat, y: y + ny * lat, ang, nx, ny, race, i };
  };

  T.racePoint = function (s, extra) {
    const p0 = T.pointAt(s, 0);
    const lat = LD.clamp(p0.race + (extra || 0), -T.HW + 22, T.HW - 22);
    return { x: p0.x + p0.nx * lat, y: p0.y + p0.ny * lat, ang: p0.ang };
  };

  T.alleyPointAt = function (d, lat) {
    const P = T.alley.P;
    d = LD.clamp(d, 0, T.alley.len);
    let i = 0;
    while (i < P.length - 2 && P[i + 1].s < d) i++;
    const a = P[i], b = P[i + 1];
    const t = LD.clamp((d - a.s) / Math.max(1e-6, b.s - a.s), 0, 1);
    const nx = LD.lerp(a.nx, b.nx, t), ny = LD.lerp(a.ny, b.ny, t);
    const off = lat == null ? LD.lerp(a.off, b.off, t) : lat;
    return { x: LD.lerp(a.x, b.x, t) + nx * off, y: LD.lerp(a.y, b.y, t) + ny * off, ang: Math.atan2(LD.lerp(a.ty, b.ty, t), LD.lerp(a.tx, b.tx, t)) };
  };

  // Starting grid: two staggered columns behind the line. Slot 0 = pole.
  T.gridSlot = function (i) {
    const row = Math.floor(i / 2), col = i % 2;
    const s = T.L - 70 - row * 64 - col * 32;
    const p = T.pointAt(s, col === 0 ? -40 : 40);
    return { x: p.x, y: p.y, h: p.ang, s };
  };

  // Self-check used by the headless test: closest approach of distant parts.
  T.validate = function () {
    const S = T.S, n = T.N;
    let minSep = Infinity;
    for (let i = 0; i < n; i += 2) {
      for (let j = i + 2; j < n; j += 2) {
        const ds = Math.min(Math.abs(S[i].s - S[j].s), T.L - Math.abs(S[i].s - S[j].s));
        if (ds < 700) continue;
        const d = Math.hypot(S[i].x - S[j].x, S[i].y - S[j].y);
        if (d < minSep) minSep = d;
      }
    }
    const A = T.alley;
    let alleyClear = Infinity;
    A.P.forEach((p) => {
      if (p.s < 260 || p.s > A.len - 260) return;
      alleyClear = Math.min(alleyClear, T.nearest(p.x, p.y, null, true).d);
    });
    const cpInAlley = T.checkpoints.filter((c) => c > A.sA - 50 && c < A.sB + 50).length;
    return { L: T.L, N: n, minSep, alleyClear, alleyLen: A.len, skipped: A.sB - A.sA, cpInAlley };
  };
})();
