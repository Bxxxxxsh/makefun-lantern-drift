// items.js — market-goods power-ups: item boxes (respawning), position-weighted
// rolls, chili boost, lantern shield, dumpling slick hazards, firecracker rockets.
(function () {
  'use strict';
  const LD = window.LD;
  const I = (LD.items = {});

  I.LIST = ['chili', 'shield', 'slick', 'cracker'];
  I.NAMES = { chili: 'CHILI BOOST', shield: 'LANTERN SHIELD', slick: 'DUMPLING SLICK', cracker: 'FIRECRACKER' };
  I.HINTS = { chili: 'burst of speed', shield: 'blocks one hit', slick: 'drop behind: spins', cracker: 'homes ahead: stuns' };
  // weights [chili, shield, slick, cracker] for 1st place and last place; blended by position
  I.ODDS_FIRST = [5, 30, 45, 20];
  I.ODDS_LAST = [50, 15, 5, 30];
  I.BOX_R = 18;
  I.BLAST_R = 95;
  I.ROLL_T = 1.0;
  I.RESPAWN_T = 2.6;

  I.reset = function () {
    const T = LD.track;
    I.boxes = [];
    T.itemRows.forEach((s, ri) => {
      [-57, -19, 19, 57].forEach((lat, j) => {
        const p = T.pointAt(s, lat);
        I.boxes.push({ x: p.x, y: p.y, alive: true, t: 0, pop: 0, spawn: 0, phase: ri * 1.3 + j * 0.7 });
      });
    });
    I.boxes.push({ x: T.alleyBox.x, y: T.alleyBox.y, alive: true, t: 0, pop: 0, spawn: 0, phase: 2.2, alley: true });
    I.hazards = [];
    I.rockets = [];
  };

  I.odds = function (place, n) {
    const f = (place - 1) / Math.max(1, n - 1);
    return I.LIST.map((_, i) => LD.lerp(I.ODDS_FIRST[i], I.ODDS_LAST[i], f));
  };
  I.roll = function (place, n, rng) {
    const w = I.odds(place, n);
    let r = rng() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) {
      r -= w[i];
      if (r <= 0) return I.LIST[i];
    }
    return I.LIST[I.LIST.length - 1];
  };

  I.use = function (k, race) {
    const it = k.item;
    if (!it || k.rolling > 0) return false;
    k.item = null;
    const ch = Math.cos(k.h), sh = Math.sin(k.h);
    switch (it) {
      case 'chili':
        k.boost = Math.max(k.boost, 1.6);
        k.boostFrom = 'chili';
        LD.fx.burst('flame', k.x - ch * 22, k.y - sh * 22, 14, { angle: k.h + Math.PI, spread: 1.2, speed: 220, life: 0.4, size: 10, colors: ['#ff4a1f', '#ffcf3a'] });
        LD.emit('boost', { k });
        break;
      case 'shield':
        k.shield = 8;
        LD.emit('shield', { k });
        break;
      case 'slick':
        I.hazards.push({ x: k.x - ch * 40, y: k.y - sh * 40, r: 24, life: 30, grace: 0.7, owner: k, rot: k.h, born: race.t });
        if (I.hazards.length > 12) I.hazards.shift();
        LD.emit('drop', { k });
        break;
      case 'cracker': {
        const tgt = race.kartAheadWithin(k, 1800);
        I.rockets.push({ x: k.x + ch * 26, y: k.y + sh * 26, h: k.h, sp: Math.max(950, k.speed + 420), life: 2.2, owner: k, target: tgt, s: k.s, t: 0 });
        LD.emit('launch', { k, target: tgt });
        break;
      }
    }
    return true;
  };

  function explode(x, y, owner, race) {
    LD.fx.blast(x, y, I.BLAST_R);
    LD.emit('bang', { x, y, owner });
    for (const k of race.karts) {
      if (k === owner) continue;
      if (LD.dist2(k.x, k.y, x, y) < I.BLAST_R * I.BLAST_R) LD.karts.hit(k, 'cracker');
    }
    I.hazards = I.hazards.filter((h) => LD.dist2(h.x, h.y, x, y) > I.BLAST_R * I.BLAST_R);
  }

  I.update = function (dt, race) {
    const T = LD.track;
    for (const b of I.boxes) {
      b.pop = Math.max(0, b.pop - dt);
      if (!b.alive) {
        b.t -= dt;
        if (b.t <= 0) { b.alive = true; b.spawn = 0.4; }
        continue;
      }
      b.spawn = Math.max(0, b.spawn - dt);
      for (const k of race.karts) {
        if (LD.dist2(k.x, k.y, b.x, b.y) > (I.BOX_R + 16) * (I.BOX_R + 16)) continue;
        b.alive = false;
        b.t = I.RESPAWN_T;
        b.pop = 0.45;
        LD.fx.boxBurst(b.x, b.y);
        const gets = !k.item && k.rolling <= 0;
        if (gets) {
          k.rolling = I.ROLL_T;
          k.rollPick = I.roll(k.place, race.karts.length, race.rng);
        }
        LD.emit('box', { k, gets });
        break;
      }
    }
    for (const k of race.karts) {
      if (k.rolling > 0) {
        k.rolling -= dt;
        if (k.rolling <= 0) {
          k.rolling = 0;
          k.item = k.rollPick;
          LD.emit('gotitem', { k, item: k.item });
        }
      }
    }
    // dumpling slicks: one spin, then the slick is gone
    for (let i = I.hazards.length - 1; i >= 0; i--) {
      const h = I.hazards[i];
      h.life -= dt;
      h.grace -= dt;
      if (h.life <= 0) { I.hazards.splice(i, 1); continue; }
      for (const k of race.karts) {
        if (k === h.owner && h.grace > 0) continue;
        if (LD.dist2(k.x, k.y, h.x, h.y) > (h.r + 12) * (h.r + 12)) continue;
        const res = LD.karts.hit(k, 'slick');
        if (res !== 'immune') {
          LD.fx.burst('smoke', h.x, h.y, 6, { speed: 60, life: 0.6, size: 8, grow: 12, color: '#c8a35a' });
          I.hazards.splice(i, 1);
          break;
        }
      }
    }
    // firecrackers follow the street, then home in on their target
    for (let i = I.rockets.length - 1; i >= 0; i--) {
      const r = I.rockets[i];
      r.life -= dt;
      r.t += dt;
      const near = T.nearest(r.x, r.y);
      r.s = near.s;
      let tx, ty;
      const tg = r.target;
      if (tg && LD.dist2(tg.x, tg.y, r.x, r.y) < 460 * 460) { tx = tg.x; ty = tg.y; }
      else {
        const p = T.pointAt(r.s + 220, LD.clamp(near.side * 0.5, -40, 40));
        tx = p.x; ty = p.y;
      }
      const want = Math.atan2(ty - r.y, tx - r.x);
      const dh = LD.wrapAngle(want - r.h);
      r.h += LD.clamp(dh, -6 * dt, 6 * dt);
      r.x += Math.cos(r.h) * r.sp * dt;
      r.y += Math.sin(r.h) * r.sp * dt;
      if (LD.fx.rng() < 0.9) LD.fx.emit('smoke', r.x - Math.cos(r.h) * 10, r.y - Math.sin(r.h) * 10, { life: 0.5, size: 4, grow: 10, color: '#8a7a80' });
      let boom = r.life <= 0;
      const surf = T.surface(r.x, r.y);
      if (surf.type === 'wall') boom = true;
      for (const k of race.karts) {
        if (k === r.owner && r.t < 0.5) continue;
        if (LD.dist2(k.x, k.y, r.x, r.y) < 28 * 28) boom = true;
      }
      if (boom) {
        I.rockets.splice(i, 1);
        explode(r.x, r.y, r.owner, race);
      }
    }
  };

  I.incomingFor = function (k) {
    return I.rockets.some((r) => r.target === k);
  };
})();
