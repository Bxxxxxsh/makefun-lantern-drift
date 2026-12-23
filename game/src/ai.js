// ai.js — opponent drivers: racing-line following, corner braking, hazard
// avoidance, alley shortcut decisions, item tactics and rubber-banding.
(function () {
  'use strict';
  const LD = window.LD;
  const AI = (LD.ai = {});

  // index matches LD.KART_DEFS; 0 is the player's autopilot profile
  AI.PROFILES = [
    { skill: 1.0, dare: 0.5, lane: 0 },
    { skill: 0.965, dare: 0.15, lane: -0.4 },
    { skill: 0.975, dare: 0.6, lane: 0.35 },
    { skill: 0.95, dare: 0.1, lane: 0.1 },
    { skill: 0.955, dare: 0.25, lane: -0.15 },
    { skill: 0.94, dare: 0.1, lane: 0.45 },
    { skill: 0.96, dare: 0.45, lane: -0.45 },
    { skill: 0.93, dare: 0.2, lane: 0.25 },
  ];

  AI.init = function (k, prof) {
    k.ai = { skill: prof.skill, dare: prof.dare, lane: prof.lane, alley: false, decidedLap: -1, itemT: 0, stuckT: 0, revT: 0, phase: k.id * 1.7 };
  };

  AI.band = function (k, race) {
    const p = race.player;
    let m = k.ai.skill;
    if (race.phase === 'race' && !p.finished) {
      const gap = p.score - k.score; // > 0: AI is behind the player
      if (gap > 0) m *= 1 + Math.min(0.06, (gap / 2600) * 0.06);
      else m *= 1 - Math.min(0.09, (-gap / 2600) * 0.09);
    }
    k.speedMult = m;
  };

  AI.control = function (k, race, dt, out) {
    const T = LD.track, A = T.alley, ai = k.ai;
    out.steer = 0; out.throttle = 1; out.brake = 0; out.drift = false; out.item = false;
    const sp = Math.max(0, k.fwd);

    // shortcut: decide once per lap on approach
    const ds = A.sA - k.s;
    if (!ai.alley && ds > 60 && ds < 520 && ai.decidedLap !== k.lap) {
      ai.decidedLap = k.lap;
      ai.alley = race.rng() < ai.dare;
    }
    if (k.inAlley && k.s < A.sB - 30) ai.alley = true;
    if (ai.alley && (k.s > A.sB - 30 || (!k.inAlley && k.s > A.sA + 220))) ai.alley = false;

    const look = 110 + sp * 0.32;
    let tx, ty;
    if (ai.alley) {
      let along = k.inAlley ? k.alleyT * A.len + look : look - (A.sA - k.s);
      along = LD.clamp(along, 24, A.len + 300);
      const p = along > A.len ? T.racePoint(A.sB + (along - A.len), 0) : T.alleyPointAt(along);
      tx = p.x; ty = p.y;
    } else {
      const lane = ai.lane * T.HW * 0.32 + Math.sin(race.t * 0.4 + ai.phase) * 14;
      const p = T.racePoint(k.s + look, lane);
      tx = p.x; ty = p.y;
      // sidestep dumpling slicks ahead
      for (const h of LD.items.hazards) {
        const dx = h.x - k.x, dy = h.y - k.y, d = Math.hypot(dx, dy);
        if (d > 280 || d < 1) continue;
        const fwdDot = (dx * Math.cos(k.h) + dy * Math.sin(k.h)) / d;
        if (fwdDot < 0.5) continue;
        const side = -dx * Math.sin(k.h) + dy * Math.cos(k.h);
        const push = side > 0 ? -60 : 60;
        tx += -Math.sin(k.h) * push;
        ty += Math.cos(k.h) * push;
        break;
      }
    }
    const desired = Math.atan2(ty - k.y, tx - k.x);
    const diff = LD.wrapAngle(desired - k.h);
    out.steer = LD.clamp(diff * 2.6, -1, 1);

    // braking for corners ahead (v² = vc² + 2ad)
    let vlim = 9999;
    if (ai.alley && k.inAlley) vlim = 560;
    else {
      const i0 = T.indexAt(k.s);
      for (let j = 1; j < 60; j += 2) {
        const q = T.S[(i0 + j) % T.N];
        vlim = Math.min(vlim, Math.sqrt(q.vmax * q.vmax + 2 * 900 * j * T.STEP));
      }
    }
    if (sp > vlim + 20) { out.throttle = 0; out.brake = sp > vlim + 90 ? 0.7 : 0.2; }
    if (Math.abs(diff) > 1.1 && sp > 260) { out.throttle = 0; out.brake = 0.5; }

    // unstick after walls
    if (race.phase !== 'countdown' && sp < 35 && k.spin <= 0 && k.stun <= 0) ai.stuckT += dt;
    else ai.stuckT = Math.max(0, ai.stuckT - dt);
    if (ai.stuckT > 1.0) { ai.revT = 0.7; ai.stuckT = 0; }
    if (ai.revT > 0) {
      ai.revT -= dt;
      out.throttle = 0; out.brake = 1; out.steer = -out.steer;
    }

    // items
    if (k.item && k.rolling <= 0) {
      ai.itemT += dt;
      const t = ai.itemT;
      switch (k.item) {
        case 'chili': out.item = (t > 0.4 && vlim > 700 && Math.abs(diff) < 0.25) || t > 5; break;
        case 'shield': out.item = t > 0.8; break;
        case 'slick': out.item = (t > 0.6 && !!race.kartBehindWithin(k, 320)) || t > 6; break;
        case 'cracker': out.item = (t > 0.5 && !!race.kartAheadWithin(k, 800)) || t > 7; break;
      }
    } else ai.itemT = 0;
    return out;
  };
})();
