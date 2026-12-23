// main.js — bootstrap, canvas setup, ?state= query handling and fixed-step loop.
(function () {
  'use strict';
  const LD = window.LD;

  function boot() {
    const canvas = document.getElementById('game');
    if (!canvas) return;
    canvas.width = LD.W;
    canvas.height = LD.H;
    const ctx = canvas.getContext('2d');

    // Build track & pre-render night-market world + minimap
    LD.track.build();
    LD.scenery.build();
    LD.scenery.prerender();
    LD.audio.init();
    LD.input.init(canvas);

    // Deterministic screenshot state via ?state=grid|race|item|finish
    const params = new URLSearchParams(window.location.search);
    const state = params.get('state');
    if (!state || !LD.race.applyPreset(state)) {
      LD.race.reset(2026, 'title');
    }

    const driveInp = { throttle: 0, brake: 0, steer: 0, drift: false, item: false };

    function handleButton(id) {
      if (id === 'start') LD.race.startCountdown();
      else if (id === 'resume') LD.race.togglePause();
      else if (id === 'restart') LD.race.restart();
      else if (id === 'mute') LD.audio.toggleMute();
    }

    function processControls() {
      const IN = LD.input;
      const R = LD.race;

      // Any interaction unfreezes a ?state= screenshot state so the user can play immediately
      if (R.frozen && IN.anyPress()) {
        R.frozen = false;
      }

      if (IN.wasPressed('KeyM')) LD.audio.toggleMute();
      if (IN.wasPressed('KeyP')) R.togglePause();
      if (IN.wasPressed('KeyR')) R.restart();
      if (IN.wasPressed('Enter')) {
        if (R.phase === 'title' || R.phase === 'finish') R.startCountdown();
      }

      for (const click of IN.clicks) {
        const hit = LD.hud.hitTest(click.x, click.y);
        if (hit) handleButton(hit);
      }
    }

    // Immediate first paint so screenshot harnesses see a rich frame on load
    LD.render.draw(ctx);
    LD.hud.draw(ctx);

    let last = performance.now();
    let acc = 0;

    function frame(now) {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;

      processControls();

      if (!LD.race.frozen && LD.race.phase !== 'paused') {
        acc += dt;
        while (acc >= LD.STEP) {
          LD.input.readDrive(driveInp);
          LD.race.step(LD.STEP, driveInp);
          // Clear edge-triggered item press after the first sim step consumes it
          LD.input.pressed.Space = false;
          acc -= LD.STEP;
        }
      } else {
        acc = 0;
      }

      LD.render.draw(ctx);
      LD.hud.draw(ctx);
      LD.input.clearFrame();
      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
