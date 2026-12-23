// karts.js — kart physics: throttle/brake, steering, drift + mini-boost,
// surfaces, wall/crate bounces, kart-kart soft collisions, spin and stun.
(function () {
  'use strict';
  const LD = window.LD;
  const K = (LD.karts = {});

  K.MAX = 640;
  K.ACCEL = 640;
  K.BRAKE = 1300;
  K.REV_MAX = 200;
  K.COAST = 240;
  K.TURN = 2.75;
  K.BOOST_ADD = 260;
  K.BOOST_ACCEL = 1800;
  K.R = 16;
  K.SPIN_T = 0.9;
  K.STUN_T = 1.05;
  K.DRIFT_TIERS = [0.6, 1.25, 2.0];
  K.DRIFT_BOOST = [0.5, 0.85, 1.25];
  K.TIER_COLORS = ['#7fd8ff', '#ffa340', '#ff5fd2'];
  K.SURF_MULT = { road: 1, kerb: 1, alley: 0.9, side: 0.55, wall: 0.55 };

  K.create = function (def, id) {
    return {
      id, name: def.name, color: def.color, trim: def.trim, helmet: def.helmet, isPlayer: !!def.player,
      x: 0, y: 0, h: 0, vx: 0, vy: 0, fwd: 0, speed: 0, visYaw: 0,
      lap: 0, nextCp: 0, s: 0, prevS: 0, score: 0, place: id + 1, finished: false, finishTime: 0, finishPlace: 0,
      lapStart: 0, lapTimes: [], item: null, rolling: 0, rollPick: null,
      boost: 0, boostFrom: '', shield: 0, invuln: 0, spin: 0, spinDir: 1, stun: 0, hop: 0,
      drifting: false, driftDir: 0, driftCharge: 0, driftTier: 0, driftHeld: false, driftArm: 0,
      surf: 'road', inAlley: false, alleyT: 0, speedMult: 1, wrongWay: 0, bumpT: 0, ai: null,
      _surf: LD.track.newSurf(),
    };
  };

  K.place = function (k, x, y, h, speed) {
    k.x = x; k.y = y; k.h = h;
    k.vx = Math.cos(h) * speed; k.vy = Math.sin(h) * speed;
    k.fwd = speed; k.speed = speed;
  };

  K.tierOf = (c) => (c >= K.DRIFT_TIERS[2] ? 3 : c >= K.DRIFT_TIERS[1] ? 2 : c >= K.DRIFT_TIERS[0] ? 1 : 0);

  // Returns 'immune' | 'blocked' | 'hit'. A hit always gives exactly one spin.
  K.hit = function (k, type) {
    if (k.invuln > 0 || k.spin > 0 || k.stun > 0) return 'immune';
    if (k.shield > 0) {
      k.shield = 0;
      k.invuln = 0.6;
      LD.emit('blocked', { k });
      return 'blocked';
    }
    k.drifting = false;
    k.driftCharge = 0;
    k.boost = 0;
    if (type === 'slick') {
      k.spin = K.SPIN_T;
      k.spinDir = k.id % 2 ? 1 : -1;
      LD.emit('spin', { k });
    } else {
      k.stun = K.STUN_T;
      LD.emit('stun', { k });
    }
    return 'hit';
  };

  K.bounce = function (k, nx, ny, e) {
    const vn = k.vx * nx + k.vy * ny;
    if (vn >= 0) return;
    k.vx -= (1 + e) * vn * nx;
    k.vy -= (1 + e) * vn * ny;
    k.vx *= 0.86;
    k.vy *= 0.86;
    if (-vn > 110 && k.bumpT <= 0) {
      k.bumpT = 0.25;
      LD.emit('wall', { k, x: k.x - nx * K.R, y: k.y - ny * K.R, power: -vn });
    }
    if (-vn > 220 && k.drifting) { k.drifting = false; k.driftCharge = 0; }
  };

  K.wallPush = function (k, s) {
    const T = LD.track, m = s.m, a = s.a;
    const exM = m.d - (T.HW + T.SW), exA = a.d - T.AW;
    let px, py, d, ex;
    if (exA < exM) { px = a.x; py = a.y; d = a.d; ex = exA; } else { px = m.x; py = m.y; d = m.d; ex = exM; }
    if (d < 1e-6) return;
    const nx = (px - k.x) / d, ny = (py - k.y) / d;
    k.x += nx * (ex + 0.5);
    k.y += ny * (ex + 0.5);
    K.bounce(k, nx, ny, 0.4);
  };

  K.update = function (k, inp, dt, canDrive) {
    const T = LD.track, fx = LD.fx, rng = fx.rng;
    k.boost = Math.max(0, k.boost - dt);
    k.shield = Math.max(0, k.shield - dt);
    k.invuln = Math.max(0, k.invuln - dt);
    k.hop = Math.max(0, k.hop - dt);
    k.bumpT = Math.max(0, k.bumpT - dt);
    k.driftArm = Math.max(0, k.driftArm - dt);
    if (k.spin > 0) { k.spin -= dt; if (k.spin <= 0) { k.spin = 0; k.invuln = Math.max(k.invuln, 1.0); } }
    if (k.stun > 0) { k.stun -= dt; if (k.stun <= 0) { k.stun = 0; k.invuln = Math.max(k.invuln, 1.0); } }

    const surf = T.surface(k.x, k.y, k._surf);
    k.surf = surf.type;
    const ch = Math.cos(k.h), sh = Math.sin(k.h);
    let fwd = k.vx * ch + k.vy * sh;
    let lat = -k.vx * sh + k.vy * ch;
    const control = canDrive && k.spin <= 0 && k.stun <= 0;
    const steer = control ? LD.clamp(inp.steer || 0, -1, 1) : 0;
    const thr = control ? inp.throttle || 0 : 0;
    const brk = control ? inp.brake || 0 : 0;
    const boosting = k.boost > 0 && canDrive;
    const top = K.MAX * k.speedMult * (K.SURF_MULT[surf.type] || 1) + (boosting ? K.BOOST_ADD : 0);

    if (thr > 0 && fwd < top) fwd += K.ACCEL * thr * dt * (1 - 0.55 * Math.max(0, fwd) / top);
    if (boosting && fwd < top) fwd = Math.min(top, fwd + K.BOOST_ACCEL * dt);
    if (brk > 0) {
      if (fwd > 15) fwd -= K.BRAKE * brk * dt;
      else fwd = Math.max(-K.REV_MAX, fwd - 520 * brk * dt);
    }
    if (thr === 0 && brk === 0 && !boosting) {
      const c = K.COAST * dt;
      fwd = Math.abs(fwd) <= c ? 0 : fwd - Math.sign(fwd) * c;
    }
    if (fwd > top) fwd = Math.max(top, fwd - (surf.type === 'side' ? 1100 : 480) * dt);

    // drift: press while steering at speed; hold into the turn to charge tiers
    const wantDrift = control && !!inp.drift;
    if (!k.drifting) {
      if (wantDrift && !k.driftHeld) {
        k.hop = 0.18;
        k.driftArm = 0.3;
      }
      if (wantDrift && k.driftArm > 0 && Math.abs(steer) > 0.25 && fwd > 250 && surf.type !== 'side') {
        k.drifting = true;
        k.driftDir = Math.sign(steer);
        k.driftCharge = 0;
      }
    } else if (!wantDrift || fwd < 170 || !control) {
      const tier = K.tierOf(k.driftCharge);
      if (tier > 0 && control) {
        k.boost = Math.max(k.boost, K.DRIFT_BOOST[tier - 1]);
        k.boostFrom = 'drift';
        LD.emit('miniboost', { k, tier });
      }
      k.drifting = false;
      k.driftCharge = 0;
    } else {
      const into = LD.clamp(steer * k.driftDir, -1, 1);
      const before = K.tierOf(k.driftCharge);
      k.driftCharge += dt * (0.55 + 0.75 * Math.max(0, into)) * (surf.type === 'side' ? 0.3 : 1);
      if (K.tierOf(k.driftCharge) > before) LD.emit('drifttier', { k, tier: before + 1 });
    }
    k.driftHeld = wantDrift;
    k.driftTier = k.drifting ? K.tierOf(k.driftCharge) : 0;

    // steering
    const sp = Math.abs(fwd);
    const sf = LD.clamp(sp / 200, 0, 1) * (1 - 0.22 * LD.clamp((sp - 450) / 300, 0, 1));
    let turn;
    if (k.drifting) turn = k.driftDir * K.TURN * (0.5 + 0.62 * LD.clamp(steer * k.driftDir, -1, 1)) * sf * 1.05;
    else turn = steer * K.TURN * sf * (fwd < 0 ? -1 : 1);
    k.h += turn * dt;

    // lateral grip (low while drifting → visible slide)
    const grip = k.drifting ? 2.4 : k.spin > 0 || k.stun > 0 ? 1.5 : surf.type === 'side' ? 7 : 13;
    const nl = lat * Math.exp(-grip * dt);
    const lost = Math.abs(lat) - Math.abs(nl);
    if (fwd > 0) fwd += lost * (k.drifting ? 0.8 : 0.35);
    lat = nl;
    if (k.spin > 0 || k.stun > 0) {
      const d = Math.exp(-(k.stun > 0 ? 3.2 : 2.0) * dt);
      fwd *= d;
      lat *= d;
    }
    k.vx = fwd * ch - lat * sh;
    k.vy = fwd * sh + lat * ch;
    k.x += k.vx * dt;
    k.y += k.vy * dt;

    // walls & crates
    const s2 = T.surface(k.x, k.y, k._surf);
    if (s2.type === 'wall') { K.wallPush(k, s2); T.surface(k.x, k.y, k._surf); }
    for (const c of T.crates) {
      const dx = k.x - c.x, dy = k.y - c.y, d = Math.hypot(dx, dy), min = c.r + K.R - 3;
      if (d < min && d > 1e-3) {
        const nx = dx / d, ny = dy / d;
        k.x = c.x + nx * min;
        k.y = c.y + ny * min;
        K.bounce(k, nx, ny, 0.45);
      }
    }
    k.fwd = fwd;
    k.speed = Math.hypot(k.vx, k.vy);
    const targetYaw = k.drifting ? k.driftDir * 0.32 : 0;
    k.visYaw += (targetYaw - k.visYaw) * Math.min(1, dt * 10);

    // cosmetic emitters
    const bx = k.x - ch * 20, by = k.y - sh * 20;
    if (k.drifting) {
      const col = k.driftTier > 0 ? K.TIER_COLORS[k.driftTier - 1] : '#fff4d0';
      for (const side of [-1, 1]) {
        const wx = bx - sh * side * 11, wy = by + ch * side * 11;
        if (rng() < 0.8) fx.emit('spark', wx, wy, { vx: -ch * 120 + (rng() - 0.5) * 160, vy: -sh * 120 + (rng() - 0.5) * 160, life: 0.25, size: k.driftTier > 0 ? 3 : 2, color: col });
        if (k._lw && k._lw[side + 1]) fx.skid(k._lw[side + 1].x, k._lw[side + 1].y, wx, wy, 0.4);
        (k._lw || (k._lw = []))[side + 1] = { x: wx, y: wy };
      }
    } else if (k._lw) k._lw = null;
    if (boosting && rng() < 0.9) {
      fx.emit('flame', bx - ch * 6, by - sh * 6, { vx: -ch * 160 + (rng() - 0.5) * 60, vy: -sh * 160 + (rng() - 0.5) * 60, life: 0.25, size: 9, color: rng() < 0.5 ? '#ff7a1f' : '#ffd23a' });
    }
    if (surf.type === 'side' && k.speed > 200 && rng() < 0.5) {
      fx.emit('dust', bx, by, { vx: (rng() - 0.5) * 50, vy: (rng() - 0.5) * 50, life: 0.6, size: 7, grow: 14, color: '#8a7360' });
    }
    if (k.stun > 0 && rng() < 0.25) {
      fx.emit('smoke', k.x, k.y, { vx: (rng() - 0.5) * 40, vy: -30, life: 0.8, size: 8, grow: 18, color: '#5a4a50' });
    }
  };

  K.collideAll = function (karts) {
    const min = 2 * K.R - 2;
    for (let i = 0; i < karts.length; i++) {
      const a = karts[i];
      for (let j = i + 1; j < karts.length; j++) {
        const b = karts[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        const ov = min - d;
        const wa = a.boost > 0 && !(b.boost > 0) ? 0.25 : b.boost > 0 && !(a.boost > 0) ? 0.75 : 0.5;
        a.x -= nx * ov * wa; a.y -= ny * ov * wa;
        b.x += nx * ov * (1 - wa); b.y += ny * ov * (1 - wa);
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rv < 0) {
          const imp = (-(1 + 0.3) * rv) / 2;
          a.vx -= imp * nx * (wa * 2); a.vy -= imp * ny * (wa * 2);
          b.vx += imp * nx * ((1 - wa) * 2); b.vy += imp * ny * ((1 - wa) * 2);
          if (-rv > 140) LD.emit('bump', { k: a, other: b, x: a.x + nx * K.R, y: a.y + ny * K.R });
        }
      }
    }
  };
})();
