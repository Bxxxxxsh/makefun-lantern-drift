// race.js — race state machine, checkpoint lap counting, standings, camera,
// event dispatch and deterministic ?state= screenshot setups.
(function () {
  'use strict';
  const LD = window.LD;
  const R = (LD.race = {
    TOTAL_LAPS: 3,
    phase: 'title',
    karts: [],
    player: null,
    t: 0,
    countdown: 3,
    lastCountInt: 4,
    goBanner: 0,
    finishedCount: 0,
    rng: LD.makeRng(1337),
    cam: { x: 0, y: 0, zoom: 1, shake: 0 },
    toasts: [],
    frozen: false,
    autopilot: false,
    _inp: { steer: 0, throttle: 0, brake: 0, drift: false, item: false },
  });

  function syncKartTrack(k, initial) {
    const T = LD.track;
    const surf = T.surface(k.x, k.y, k._surf);
    const ns = T.progressOf(surf);
    k.surf = surf.type;
    k.inAlley = surf.inAlley;
    k.alleyT = surf.a.t || 0;
    if (initial) {
      k.s = ns;
      k.prevS = ns;
    } else {
      k.prevS = k.s;
      k.s = ns;
    }
  }

  R.reset = function (seed, startPhase) {
    const T = LD.track;
    R.rng = LD.makeRng(seed || 2026);
    LD.fx.reset(seed || 2026);
    LD.items.reset();
    LD.events.length = 0;

    R.phase = startPhase || 'title';
    R.t = 0;
    R.countdown = 3.0;
    R.lastCountInt = 4;
    R.goBanner = 0;
    R.finishedCount = 0;
    R.toasts.length = 0;
    R.frozen = false;

    R.karts = LD.KART_DEFS.map((def, i) => {
      const k = LD.karts.create(def, i);
      LD.ai.init(k, LD.ai.PROFILES[i]);
      return k;
    });
    R.player = R.karts[0];

    // Grid slot 0..7: place player in slot 3 (2nd row right) so rivals are both ahead & behind
    const order = [1, 2, 3, 0, 4, 5, 6, 7];
    order.forEach((kartIdx, slot) => {
      const g = T.gridSlot(slot);
      const k = R.karts[kartIdx];
      LD.karts.place(k, g.x, g.y, g.h, 0);
      k.lap = 0;
      k.nextCp = 0;
      k.finished = false;
      k.finishTime = 0;
      k.finishPlace = 0;
      k.lapStart = 0;
      k.lapTimes = [];
      k.item = null;
      k.rolling = 0;
      k.boost = 0;
      k.shield = 0;
      k.spin = 0;
      k.stun = 0;
      k.invuln = 0;
      syncKartTrack(k, true);
      k.score = k.s - T.L;
    });

    R.updateStandings();
    R.snapCamera();
  };

  R.startCountdown = function () {
    if (R.phase === 'title' || R.phase === 'finish') {
      if (R.phase === 'finish') R.reset(2026 + Math.floor(Math.random() * 10000), 'countdown');
      else {
        R.phase = 'countdown';
        R.countdown = 3.0;
        R.lastCountInt = 4;
        R.goBanner = 0;
        R.frozen = false;
      }
      if (LD.audio) LD.audio.play('click');
    }
  };

  R.restart = function () {
    R.reset(2026 + Math.floor(Math.random() * 10000), 'countdown');
    if (LD.audio) LD.audio.play('click');
  };

  R.togglePause = function () {
    if (R.phase === 'race' || R.phase === 'countdown') {
      R._resumePhase = R.phase;
      R.phase = 'paused';
      if (LD.audio) LD.audio.play('click');
    } else if (R.phase === 'paused') {
      R.phase = R._resumePhase || 'race';
      if (LD.audio) LD.audio.play('click');
    }
  };

  R.toast = function (text, color, dur) {
    R.toasts.push({ text, color: color || LD.PAL.gold, t: dur || 1.6, max: dur || 1.6 });
    if (R.toasts.length > 4) R.toasts.shift();
  };

  R.kartAheadWithin = function (k, maxDist) {
    const L = LD.track.L;
    let best = null, bd = maxDist;
    for (const o of R.karts) {
      if (o === k || o.finished) continue;
      const ds = ((o.s - k.s) + L) % L;
      if (ds > 20 && ds < bd) { bd = ds; best = o; }
    }
    return best;
  };

  R.kartBehindWithin = function (k, maxDist) {
    const L = LD.track.L;
    let best = null, bd = maxDist;
    for (const o of R.karts) {
      if (o === k || o.finished) continue;
      const ds = ((k.s - o.s) + L) % L;
      if (ds > 20 && ds < bd) { bd = ds; best = o; }
    }
    return best;
  };

  function updateProgress(k, dt) {
    const T = LD.track;
    const L = T.L;
    const cps = T.checkpoints;
    syncKartTrack(k, false);

    if (k.finished) {
      k.wrongWay = 0;
      k.score = R.TOTAL_LAPS * L + (10000 - k.finishPlace * 100);
      return;
    }

    // Forward arc delta handling wrap around L
    let ds = k.s - k.prevS;
    if (ds < -L * 0.5) ds += L;
    else if (ds > L * 0.5) ds -= L;

    // Honest sequential checkpoint advancement
    if (ds > 0 && k.nextCp < cps.length) {
      const cp = cps[k.nextCp];
      // Check if we crossed cp moving forward (either normal or wrap)
      const crossed = (k.prevS <= cp && k.s >= cp && (k.s - k.prevS) < L * 0.5);
      if (crossed) {
        k.nextCp++;
      }
    }

    // Finish line crossing (s wraps from > 0.75*L to < 0.25*L)
    if (k.nextCp >= cps.length && k.prevS > L * 0.75 && k.s < L * 0.25) {
      k.lap++;
      k.nextCp = 0;
      const lt = R.t - k.lapStart;
      k.lapTimes.push(lt);
      k.lapStart = R.t;

      if (k.lap >= R.TOTAL_LAPS) {
        if (!k.finished) {
          k.finished = true;
          k.finishTime = R.t;
          k.finishPlace = ++R.finishedCount;
          LD.emit('finish', { k, place: k.finishPlace });
        }
      } else {
        LD.emit(k.lap === R.TOTAL_LAPS - 1 ? 'finallap' : 'lap', { k, lap: k.lap + 1 });
      }
    }

    // Wrong-way check (only when racing and not finished)
    if (R.phase === 'race' && !k.finished && k.speed > 75 && k.spin <= 0 && k.stun <= 0) {
      const p = T.S[k._surf.m.i];
      if (p) {
        const dot = Math.cos(k.h) * p.tx + Math.sin(k.h) * p.ty;
        if (dot < -0.35) k.wrongWay = Math.min(3, k.wrongWay + dt);
        else k.wrongWay = Math.max(0, k.wrongWay - dt * 2.5);
      }
    } else {
      k.wrongWay = Math.max(0, k.wrongWay - dt * 3);
    }

    // Continuous race score for live standings & rubber-banding
    if (k.finished) {
      k.score = R.TOTAL_LAPS * L + (10000 - k.finishPlace * 100);
    } else {
      const adjS = (k.nextCp === 0 && k.s > L * 0.7) ? (k.s - L) : k.s;
      k.score = k.lap * L + adjS;
    }
  }

  R.updateStandings = function () {
    const sorted = R.karts.slice().sort((a, b) => b.score - a.score);
    sorted.forEach((k, i) => {
      k.place = k.finished ? k.finishPlace : i + 1;
    });
    R.standings = sorted;
  };

  function drainEvents() {
    const p = R.player;
    const fx = LD.fx;
    const au = LD.audio;
    while (LD.events.length) {
      const e = LD.events.shift();
      const isP = e.k === p;
      switch (e.type) {
        case 'box':
          if (isP && au) au.play('box');
          break;
        case 'gotitem':
          if (isP) {
            if (au) au.play('gotitem');
            R.toast(LD.items.NAMES[e.item] + '!', LD.PAL.gold, 1.3);
          }
          break;
        case 'boost':
          if (isP) {
            if (au) au.play('boost');
            R.cam.shake = Math.max(R.cam.shake, 5);
            fx.floatText(p.x, p.y - 26, 'CHILI BOOST!', '#ff8a1f');
          }
          break;
        case 'miniboost':
          if (isP) {
            if (au) au.play('miniboost', { tier: e.tier });
            R.cam.shake = Math.max(R.cam.shake, 2 + e.tier);
            fx.floatText(p.x, p.y - 26, e.tier === 3 ? 'ULTRA DRIFT!' : e.tier === 2 ? 'SUPER DRIFT!' : 'MINI BOOST!', LD.karts.TIER_COLORS[e.tier - 1]);
          }
          break;
        case 'drifttier':
          if (isP && au) au.play('drifttier', { tier: e.tier });
          break;
        case 'shield':
          if (isP) {
            if (au) au.play('shield');
            fx.floatText(p.x, p.y - 26, 'SHIELD UP!', '#ffcf5a');
          }
          break;
        case 'blocked':
          fx.emit('ring', e.k.x, e.k.y, { life: 0.4, size: 18, grow: 110, color: '#ffcf5a' });
          fx.floatText(e.k.x, e.k.y - 26, 'BLOCKED!', '#ffcf5a');
          if (isP && au) au.play('blocked');
          break;
        case 'drop':
          if (isP && au) au.play('drop');
          break;
        case 'launch':
          if (isP && au) au.play('launch');
          break;
        case 'bang': {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d < 700) {
            R.cam.shake = Math.max(R.cam.shake, LD.clamp((1 - d / 700) * 14, 2, 14));
            if (au) au.play('bang');
          }
          break;
        }
        case 'spin':
          fx.floatText(e.k.x, e.k.y - 26, 'SLIP!', '#ffd92e');
          if (isP) {
            R.cam.shake = Math.max(R.cam.shake, 9);
            if (au) au.play('spin');
          }
          break;
        case 'stun':
          fx.floatText(e.k.x, e.k.y - 26, 'STUNNED!', '#ff4436');
          if (isP) {
            R.cam.shake = Math.max(R.cam.shake, 12);
            if (au) au.play('stun');
          }
          break;
        case 'wall':
          fx.burst('spark', e.x, e.y, 6, { speed: 180, life: 0.25, size: 2.5, colors: ['#ffcf5a', '#ffffff'] });
          if (isP) {
            R.cam.shake = Math.max(R.cam.shake, LD.clamp(e.power / 60, 2, 7));
            if (au) au.play('wall');
          }
          break;
        case 'bump':
          fx.burst('spark', e.x, e.y, 5, { speed: 160, life: 0.22, size: 2.5, colors: ['#fff4d0', '#ffcf5a'] });
          if ((e.k === p || e.other === p) && au) au.play('bump');
          break;
        case 'lap':
          if (isP) {
            if (au) au.play('lap');
            R.toast('LAP ' + e.lap + ' / ' + R.TOTAL_LAPS, '#22e0f0', 1.8);
          }
          break;
        case 'finallap':
          if (isP) {
            if (au) au.play('finallap');
            R.toast('FINAL LAP!', '#ff4436', 2.2);
          }
          break;
        case 'finish':
          if (isP) {
            if (au) au.play('finish');
            fx.confetti(p.x, p.y, 110);
            R.phase = 'finish';
            // Estimate finish times for AI karts still on track so the results table is complete
            R.finalizeStandings();
          }
          break;
      }
    }
  }

  R.finalizeStandings = function () {
    const L = LD.track.L;
    const totalDist = R.TOTAL_LAPS * L;
    const remaining = R.karts.filter((k) => !k.finished).sort((a, b) => b.score - a.score);
    let place = R.finishedCount;
    for (const k of remaining) {
      place++;
      const distLeft = Math.max(40, totalDist - k.score);
      const estSpeed = Math.max(380, LD.karts.MAX * (k.ai ? k.ai.skill : 0.94) * 0.78);
      k.finishPlace = place;
      k.finishTime = R.t + distLeft / estSpeed;
    }
    R.standings = R.karts.slice().sort((a, b) => a.finishPlace - b.finishPlace);
  };

  R.snapCamera = function () {
    const p = R.player;
    if (!p) return;
    if (R.phase === 'title') {
      // Frame the entire 8-kart starting grid + chequered finish line ahead
      const mid = LD.track.pointAt(LD.track.L - 125, 0);
      R.cam.x = mid.x;
      R.cam.y = mid.y;
      R.cam.zoom = 1.02;
      R.cam.shake = 0;
      return;
    }
    R.cam.x = p.x + Math.cos(p.h) * 80;
    R.cam.y = p.y + Math.sin(p.h) * 80;
    R.cam.zoom = 1.0;
    R.cam.shake = 0;
  };

  function updateCamera(dt) {
    const p = R.player;
    const cam = R.cam;
    if (R.phase === 'title') {
      const mid = LD.track.pointAt(LD.track.L - 125, 0);
      cam.x = LD.lerp(cam.x, mid.x, Math.min(1, dt * 5));
      cam.y = LD.lerp(cam.y, mid.y, Math.min(1, dt * 5));
      cam.zoom = LD.lerp(cam.zoom, 1.02, Math.min(1, dt * 5));
      cam.shake = 0;
      return;
    }
    const look = LD.clamp(p.speed * 0.22, 40, 165);
    const tx = p.x + Math.cos(p.h) * look;
    const ty = p.y + Math.sin(p.h) * look;
    const sm = 1 - Math.exp(-7.5 * dt);
    cam.x += (tx - cam.x) * sm;
    cam.y += (ty - cam.y) * sm;
    const targetZoom = p.boost > 0 ? 0.92 : p.speed > 560 ? 0.96 : 1.0;
    cam.zoom += (targetZoom - cam.zoom) * (1 - Math.exp(-4.5 * dt));
    cam.shake = Math.max(0, cam.shake - dt * 28);
  }

  R.step = function (dt, playerInput) {
    if (R.frozen || R.phase === 'paused') return;

    // Update HUD toasts
    for (let i = R.toasts.length - 1; i >= 0; i--) {
      R.toasts[i].t -= dt;
      if (R.toasts[i].t <= 0) R.toasts.splice(i, 1);
    }

    if (R.phase === 'title') {
      LD.fx.update(dt, R.cam);
      updateCamera(dt);
      if (LD.audio) LD.audio.updateEngine(0, false, false, false);
      return;
    }

    let canDrive = false;
    if (R.phase === 'countdown') {
      R.countdown -= dt;
      const ci = Math.ceil(R.countdown);
      if (ci < R.lastCountInt && ci >= 1) {
        R.lastCountInt = ci;
        if (LD.audio) LD.audio.play('countdown');
      }
      if (R.countdown <= 0) {
        R.countdown = 0;
        R.phase = 'race';
        R.goBanner = 0.95;
        if (LD.audio) LD.audio.play('go');
      }
    } else if (R.phase === 'race') {
      canDrive = true;
      R.t += dt;
      if (R.goBanner > 0) R.goBanner = Math.max(0, R.goBanner - dt);
    } else if (R.phase === 'finish') {
      canDrive = true; // AI & player coast/autopilot past the line while confetti falls
      R.t += dt;
    }

    // Update each kart
    for (const k of R.karts) {
      let inp;
      if (k.isPlayer && !R.autopilot && R.phase !== 'finish') {
        inp = playerInput || R._inp;
        k.speedMult = 1.0;
      } else {
        LD.ai.band(k, R);
        if (k.isPlayer) k.speedMult = 1.0;
        inp = LD.ai.control(k, R, dt, R._inp);
      }
      if (canDrive && inp.item && k.item && k.rolling <= 0) {
        LD.items.use(k, R);
      }
      LD.karts.update(k, inp, dt, canDrive);
    }

    LD.karts.collideAll(R.karts);

    for (const k of R.karts) {
      updateProgress(k, dt);
    }

    LD.items.update(dt, R);
    R.updateStandings();
    drainEvents();

    // Speed lines & particles
    const p = R.player;
    const speedInt = (R.phase === 'race' && (p.boost > 0 || p.speed > 590))
      ? LD.clamp((p.speed - 540) / 320 + (p.boost > 0 ? 0.55 : 0), 0, 1)
      : 0;
    LD.fx.updateLines(speedInt, dt);
    LD.fx.update(dt, R.cam);
    updateCamera(dt);

    if (LD.audio) {
      LD.audio.updateEngine(p.speed, p.boost > 0, p.drifting, R.phase === 'race' || R.phase === 'countdown');
    }
  };

  // Deterministic screenshot states: ?state=grid | race | item | finish
  R.applyPreset = function (stateName) {
    const T = LD.track;
    const s = (stateName || '').toLowerCase();
    if (s === 'grid') {
      R.reset(101, 'title');
      // Pre-warm a few frames of stall steam so the night market feels alive
      for (let i = 0; i < 40; i++) LD.fx.update(LD.STEP, R.cam);
      R.snapCamera();
      R.frozen = true;
      return true;
    }

    if (s === 'race') {
      R.reset(202, 'race');
      R.t = 34.82;
      // Place a tight pack on a dramatic curved bend near s = 3950 (with red/cream kerbs, stalls, lanterns)
      const baseS = 3920;
      const pack = [
        { id: 1, ds: 135, lat: -24, sp: 615 },
        { id: 0, ds: 0, lat: 18, sp: 635, drift: true },
        { id: 2, ds: -95, lat: -36, sp: 600 },
        { id: 4, ds: -190, lat: 34, sp: 590 },
        { id: 3, ds: -290, lat: -16, sp: 585 },
        { id: 5, ds: -410, lat: 24, sp: 575 },
        { id: 6, ds: -560, lat: -20, sp: 565 },
        { id: 7, ds: -720, lat: 10, sp: 555 },
      ];
      pack.forEach((cfg) => {
        const k = R.karts[cfg.id];
        const pt = T.pointAt(baseS + cfg.ds, cfg.lat);
        LD.karts.place(k, pt.x, pt.y, pt.ang, cfg.sp);
        k.lap = 1; // Lap 2 / 3
        k.nextCp = 1;
        k.lapStart = 21.4;
        k.lapTimes = [21.4];
        syncKartTrack(k, true);
      });
      const p = R.player;
      p.item = 'chili';
      p.drifting = true;
      p.driftDir = -1;
      p.driftCharge = 1.45;
      p.driftTier = 2;
      p.boost = 0.4;
      R.snapCamera();

      // Step 22 frames so drift sparks, skid marks, exhaust flames, speed lines and steam are genuine
      const driveInp = { throttle: 1, brake: 0, steer: -0.75, drift: true, item: false };
      for (let i = 0; i < 22; i++) {
        R.step(LD.STEP, driveInp);
      }
      R.frozen = true;
      return true;
    }

    if (s === 'item') {
      R.reset(303, 'race');
      R.t = 46.15;
      // Stage right approaching itemRow[0] (around s ~ 1200) so glowing item boxes are right in view!
      const rowS = T.itemRows[0];
      const baseS = (rowS - 230 + T.L) % T.L;
      const pack = [
        { id: 2, ds: 210, lat: -22, sp: 560 },
        { id: 1, ds: 120, lat: 36, sp: 490 },
        { id: 0, ds: 0, lat: -14, sp: 680 },
        { id: 6, ds: -110, lat: 32, sp: 575 },
        { id: 4, ds: -220, lat: -30, sp: 560 },
        { id: 3, ds: -360, lat: 12, sp: 550 },
        { id: 5, ds: -510, lat: -18, sp: 540 },
        { id: 7, ds: -680, lat: 24, sp: 530 },
      ];
      pack.forEach((cfg) => {
        const k = R.karts[cfg.id];
        const pt = T.pointAt(baseS + cfg.ds, cfg.lat);
        LD.karts.place(k, pt.x, pt.y, pt.ang, cfg.sp);
        k.lap = 1;
        k.nextCp = 0;
        k.lapStart = 23.1;
        k.lapTimes = [23.1];
        syncKartTrack(k, true);
      });
      const p = R.player;
      p.item = 'chili';
      p.shield = 6.2;
      p.boost = 0.85;

      // Place a readable dumpling slick just ahead on the right lane
      const slickPt = T.pointAt(baseS + 140, 38);
      LD.items.hazards.push({
        x: slickPt.x, y: slickPt.y, r: 24, life: 25, grace: 0, owner: R.karts[2], rot: slickPt.ang, born: R.t - 1,
      });

      // Launch a firecracker rocket flying ahead toward Ginger Gale (id 2)
      const rktPt = T.pointAt(baseS + 68, -18);
      LD.items.rockets.push({
        x: rktPt.x, y: rktPt.y, h: rktPt.ang, sp: 780, life: 1.6, owner: p, target: R.karts[2], s: baseS + 68, t: 0.25,
      });

      // Spin Bao Bolt (id 1) slightly on the right to show spinout readability
      R.karts[1].spin = 0.55;
      R.karts[1].spinDir = 1;

      R.snapCamera();
      const driveInp = { throttle: 1, brake: 0, steer: 0, drift: false, item: false };
      for (let i = 0; i < 12; i++) {
        R.step(LD.STEP, driveInp);
      }
      R.frozen = true;
      return true;
    }

    if (s === 'finish') {
      R.reset(404, 'race');
      R.t = 68.42;
      // Place player just past the chequered finish line in 1st place!
      const pPt = T.pointAt(110, -14);
      const p = R.player;
      LD.karts.place(p, pPt.x, pPt.y, pPt.ang, 540);
      p.lap = 3;
      p.finished = true;
      p.finishPlace = 1;
      p.place = 1;
      p.finishTime = 68.42;
      p.lapTimes = [23.45, 22.61, 22.36];
      syncKartTrack(p, true);

      const rivals = [
        { id: 1, s: T.L - 35, lat: 28, time: 69.18, laps: [23.82, 22.90, 22.46] },
        { id: 2, s: T.L - 115, lat: -32, time: 70.05, laps: [24.01, 23.12, 22.92] },
        { id: 6, s: T.L - 210, lat: 22, time: 71.24, laps: [24.44, 23.51, 23.29] },
        { id: 4, s: T.L - 330, lat: -18, time: 72.10, laps: [24.75, 23.80, 23.55] },
        { id: 3, s: T.L - 440, lat: 30, time: 73.02, laps: [25.10, 24.05, 23.87] },
        { id: 5, s: T.L - 580, lat: -24, time: 74.15, laps: [25.42, 24.48, 24.25] },
        { id: 7, s: T.L - 720, lat: 14, time: 75.38, laps: [25.91, 24.85, 24.62] },
      ];
      rivals.forEach((cfg, idx) => {
        const k = R.karts[cfg.id];
        const pt = T.pointAt(cfg.s, cfg.lat);
        LD.karts.place(k, pt.x, pt.y, pt.ang, 520);
        k.lap = 3;
        k.finished = true;
        k.finishPlace = idx + 2;
        k.finishTime = cfg.time;
        k.lapTimes = cfg.laps;
        syncKartTrack(k, true);
      });
      R.finishedCount = 8;
      R.phase = 'finish';
      R.standings = R.karts.slice().sort((a, b) => a.finishPlace - b.finishPlace);
      R.snapCamera();
      LD.fx.confetti(p.x - 40, p.y, 130);
      for (let i = 0; i < 18; i++) LD.fx.update(LD.STEP, R.cam);
      R.frozen = true;
      return true;
    }

    return false;
  };
})();
