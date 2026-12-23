// audio.js — synthesized WebAudio SFX and engine hum with mute toggle,
// unlocked cleanly on the first user gesture.
(function () {
  'use strict';
  const LD = window.LD;
  const A = (LD.audio = { muted: false, ready: false, ctx: null });

  let master = null;
  let engOsc = null;
  let engGain = null;
  let engFilter = null;

  A.init = function () {
    // Context is created lazily on first user gesture to satisfy browser autoplay policy.
    A.muted = false;
  };

  A.unlock = function () {
    if (A.ready) {
      if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume().catch(() => {});
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      const ctx = new Ctx();
      A.ctx = ctx;
      master = ctx.createGain();
      master.gain.value = A.muted ? 0 : 0.35;
      master.connect(ctx.destination);

      // Continuous subtle engine hum
      engOsc = ctx.createOscillator();
      engOsc.type = 'sawtooth';
      engOsc.frequency.value = 65;
      engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 260;
      engGain = ctx.createGain();
      engGain.gain.value = 0;
      engOsc.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);
      engOsc.start();

      A.ready = true;
    } catch (_) {
      // Audio unavailable (headless or restricted)
    }
  };

  A.toggleMute = function () {
    A.muted = !A.muted;
    if (master && A.ctx) {
      master.gain.setTargetAtTime(A.muted ? 0 : 0.35, A.ctx.currentTime, 0.02);
    }
    return A.muted;
  };

  A.updateEngine = function (speed, boosting, drifting, active) {
    if (!A.ready || !engOsc || !engGain || !A.ctx) return;
    const now = A.ctx.currentTime;
    if (!active || A.muted) {
      engGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }
    const norm = LD.clamp(speed / 640, 0, 1.4);
    const freq = 58 + norm * 115 + (boosting ? 42 : 0) + (drifting ? 15 : 0);
    const cut = 220 + norm * 420 + (boosting ? 350 : 0);
    const vol = 0.055 + norm * 0.055 + (boosting ? 0.03 : 0);
    engOsc.frequency.setTargetAtTime(freq, now, 0.05);
    engFilter.frequency.setTargetAtTime(cut, now, 0.05);
    engGain.gain.setTargetAtTime(vol, now, 0.06);
  };

  function tone(freq, dur, type, vol, freqEnd, delay) {
    if (!A.ready || A.muted || !A.ctx || !master) return;
    const ctx = A.ctx;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd != null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(vol || 0.25, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, cutoff, delay) {
    if (!A.ready || A.muted || !A.ctx || !master) return;
    const ctx = A.ctx;
    const t0 = ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff || 900, t0);
    f.frequency.exponentialRampToValueAtTime(140, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol || 0.22, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0);
  }

  A.play = function (name, data) {
    if (!A.ready || A.muted) return;
    switch (name) {
      case 'countdown':
        tone(440, 0.16, 'triangle', 0.28, 420);
        break;
      case 'go':
        tone(880, 0.34, 'triangle', 0.34, 920);
        tone(660, 0.34, 'sine', 0.2, 660);
        break;
      case 'box':
        tone(520, 0.08, 'sine', 0.22, 780);
        tone(780, 0.1, 'triangle', 0.2, 1040, 0.05);
        break;
      case 'gotitem':
        tone(660, 0.09, 'triangle', 0.24, 880);
        tone(990, 0.14, 'triangle', 0.26, 1320, 0.07);
        break;
      case 'boost':
        tone(220, 0.32, 'sawtooth', 0.2, 640);
        noise(0.28, 0.18, 1600);
        break;
      case 'miniboost': {
        const tier = (data && data.tier) || 1;
        tone(340 + tier * 110, 0.18, 'triangle', 0.24, 620 + tier * 140);
        break;
      }
      case 'drifttier': {
        const tier = (data && data.tier) || 1;
        tone(520 + tier * 160, 0.09, 'sine', 0.16, 680 + tier * 160);
        break;
      }
      case 'shield':
        tone(420, 0.22, 'sine', 0.22, 840);
        tone(630, 0.26, 'triangle', 0.18, 945, 0.06);
        break;
      case 'blocked':
        tone(740, 0.12, 'square', 0.2, 1180);
        tone(1180, 0.16, 'triangle', 0.18, 520, 0.06);
        break;
      case 'drop':
        tone(320, 0.12, 'sine', 0.2, 150);
        break;
      case 'launch':
        tone(480, 0.25, 'sawtooth', 0.18, 1280);
        noise(0.16, 0.14, 2400);
        break;
      case 'bang':
        noise(0.38, 0.35, 1100);
        tone(140, 0.32, 'sawtooth', 0.26, 36);
        break;
      case 'spin':
        tone(580, 0.28, 'sine', 0.22, 220);
        tone(440, 0.24, 'triangle', 0.16, 180, 0.12);
        break;
      case 'stun':
        tone(260, 0.24, 'square', 0.2, 110);
        noise(0.22, 0.22, 800);
        break;
      case 'bump':
      case 'wall':
        tone(140, 0.09, 'triangle', 0.18, 65);
        noise(0.08, 0.14, 520);
        break;
      case 'lap':
        tone(523, 0.11, 'triangle', 0.24);
        tone(659, 0.11, 'triangle', 0.24, null, 0.09);
        tone(784, 0.2, 'triangle', 0.26, null, 0.18);
        break;
      case 'finallap':
        tone(587, 0.11, 'triangle', 0.26);
        tone(740, 0.11, 'triangle', 0.26, null, 0.09);
        tone(880, 0.11, 'triangle', 0.26, null, 0.18);
        tone(1175, 0.28, 'triangle', 0.3, null, 0.27);
        break;
      case 'finish': {
        const notes = [523, 659, 784, 1046];
        notes.forEach((n, i) => tone(n, i === 3 ? 0.42 : 0.12, 'triangle', 0.28, null, i * 0.1));
        break;
      }
      case 'click':
        tone(680, 0.06, 'triangle', 0.18, 860);
        break;
    }
  };
})();
