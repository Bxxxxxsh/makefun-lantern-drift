// input.js — keyboard driving & shortcuts plus canvas mouse click hit-testing.
(function () {
  'use strict';
  const LD = window.LD;
  const IN = (LD.input = {
    keys: Object.create(null),
    pressed: Object.create(null),
    clicks: [],
    mouseX: 0,
    mouseY: 0,
  });

  const PREVENT = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'Space', 'Enter',
  ]);

  IN.init = function (canvas) {
    IN.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      if (PREVENT.has(e.code)) e.preventDefault();
      if (LD.audio) LD.audio.unlock();
      if (!IN.keys[e.code]) IN.pressed[e.code] = true;
      IN.keys[e.code] = true;
    }, { passive: false });

    window.addEventListener('keyup', (e) => {
      IN.keys[e.code] = false;
    });

    window.addEventListener('blur', () => {
      for (const k in IN.keys) IN.keys[k] = false;
    });

    const toCanvas = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * LD.W,
        y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * LD.H,
      };
    };

    canvas.addEventListener('mousemove', (e) => {
      const p = toCanvas(e);
      IN.mouseX = p.x;
      IN.mouseY = p.y;
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (LD.audio) LD.audio.unlock();
      const p = toCanvas(e);
      IN.mouseX = p.x;
      IN.mouseY = p.y;
      IN.clicks.push(p);
    });
  };

  IN.wasPressed = function (code) {
    return !!IN.pressed[code];
  };

  IN.anyPress = function () {
    for (const k in IN.pressed) if (IN.pressed[k]) return true;
    return IN.clicks.length > 0;
  };

  IN.readDrive = function (out) {
    const k = IN.keys;
    out.throttle = (k.ArrowUp || k.KeyW) ? 1 : 0;
    out.brake = (k.ArrowDown || k.KeyS) ? 1 : 0;
    const left = (k.ArrowLeft || k.KeyA) ? 1 : 0;
    const right = (k.ArrowRight || k.KeyD) ? 1 : 0;
    out.steer = right - left;
    out.drift = !!(k.ShiftLeft || k.ShiftRight);
    out.item = !!IN.pressed.Space;
    return out;
  };

  IN.clearFrame = function () {
    for (const k in IN.pressed) IN.pressed[k] = false;
    IN.clicks.length = 0;
  };
})();
