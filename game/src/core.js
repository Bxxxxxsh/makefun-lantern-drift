// core.js — shared namespace, math helpers, seeded RNG, palette and kart roster.
(function () {
  'use strict';
  const LD = (window.LD = window.LD || {});

  LD.W = 1280;
  LD.H = 720;
  LD.TAU = Math.PI * 2;
  LD.STEP = 1 / 60;

  LD.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  LD.lerp = (a, b, t) => a + (b - a) * t;
  LD.wrapAngle = (a) => {
    while (a > Math.PI) a -= LD.TAU;
    while (a < -Math.PI) a += LD.TAU;
    return a;
  };
  LD.dist2 = (ax, ay, bx, by) => {
    const dx = ax - bx, dy = ay - by;
    return dx * dx + dy * dy;
  };
  LD.easeOut = (t) => 1 - (1 - t) * (1 - t);

  // mulberry32 — small deterministic RNG so screenshot states are repeatable.
  LD.makeRng = function (seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  LD.makeCanvas = function (w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  LD.ordinal = (n) => (n === 1 ? 'ST' : n === 2 ? 'ND' : n === 3 ? 'RD' : 'TH');
  LD.fmtTime = function (t) {
    if (!isFinite(t)) t = 0;
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
  };

  LD.roundRect = function (ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  LD.starPath = function (ctx, x, y, r, points) {
    const n = points || 5;
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      const rr = i % 2 === 0 ? r : r * 0.45;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  LD.FONT = "'Trebuchet MS', 'Segoe UI', Verdana, sans-serif";
  LD.font = (size, weight) => (weight || 'bold') + ' ' + size + 'px ' + LD.FONT;

  // Dusk night-market palette.
  LD.PAL = {
    roofBase: '#140d19',
    plaza: '#261b29',
    curb: '#0d0810',
    side: '#4c3b47',
    road: '#2f2c3d',
    edge: '#eadfc6',
    kerbA: '#d8323a',
    kerbB: '#f6ead0',
    alley: '#5d4637',
    gold: '#ffcf5a',
    lantern: '#ff4436',
    text: '#fff6e6',
    hudBg: 'rgba(22,12,30,0.82)',
    hudEdge: '#ffb347',
  };

  // Eight racers with clearly separated hues. Index 0 is the player.
  LD.KART_DEFS = [
    { name: 'Mei', color: '#22e0f0', trim: '#0b5f73', helmet: '#ffffff', player: true },
    { name: 'Bao Bolt', color: '#ef3b3b', trim: '#6e1212', helmet: '#ffe08a' },
    { name: 'Ginger Gale', color: '#ff8a1f', trim: '#7a3a06', helmet: '#fff1d6' },
    { name: 'Yuzu Yo', color: '#ffd92e', trim: '#7a5c00', helmet: '#3a2a10' },
    { name: 'Matcha Mo', color: '#4fdc6a', trim: '#145c25', helmet: '#f5ffe8' },
    { name: 'Indigo Ink', color: '#3d72ff', trim: '#132f80', helmet: '#d8e4ff' },
    { name: 'Taro Tam', color: '#b05cff', trim: '#4a1880', helmet: '#f3e6ff' },
    { name: 'Lychee Lu', color: '#ff5fb0', trim: '#7a1a4c', helmet: '#fff0f7' },
  ];

  // Simple event bus drained once per step by race.js (audio, messages, effects).
  LD.events = [];
  LD.emit = (type, data) => {
    const e = data || {};
    e.type = type;
    LD.events.push(e);
  };
})();
