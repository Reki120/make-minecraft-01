// Every sound is synthesised here with WebAudio: a filter-swept noise burst for a broken block, a
// short wood click for placing, a two-note chime for a shard, and the deep rise that announces a
// gravity turn. There are no audio files; the context is created on the first click.
(function () {
  'use strict';

  function createAudio() {
    let ctx = null;
    let master = null;
    let noise = null;

    function ensure() {
      if (ctx) {
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        return ctx;
      }
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      const length = Math.floor(ctx.sampleRate * 0.5);
      noise = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      return ctx;
    }

    function tone(freq, start, duration, type, volume, glideTo) {
      const t0 = ctx.currentTime + start;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + duration);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    }

    function burst(start, duration, volume, type, frequency, sweep) {
      const t0 = ctx.currentTime + start;
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(frequency, t0);
      if (sweep) filter.frequency.exponentialRampToValueAtTime(sweep, t0 + duration);
      filter.Q.value = 0.9;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t0);
      src.stop(t0 + duration + 0.02);
    }

    function play(name, variant) {
      if (!ensure()) return;
      switch (name) {
        case 'mine':
          burst(0, 0.1, 0.22, 'lowpass', 1100, 380);
          tone(120 + (variant % 3) * 22, 0, 0.09, 'triangle', 0.12);
          break;
        case 'place':
          burst(0, 0.05, 0.12, 'bandpass', 900, 500);
          tone(330, 0, 0.07, 'square', 0.07);
          break;
        case 'pickup':
          tone(920, 0, 0.18, 'sine', 0.18);
          tone(1380, 0.07, 0.24, 'sine', 0.14);
          tone(1840, 0.15, 0.2, 'triangle', 0.06);
          break;
        case 'jump':
          tone(300, 0, 0.1, 'sine', 0.05, 430);
          break;
        case 'flip':
          burst(0, 0.7, 0.28, 'bandpass', 200, 2400);
          tone(58, 0.02, 0.9, 'sawtooth', 0.16, 92);
          tone(230, 0.2, 0.55, 'sine', 0.08, 690);
          break;
        case 'win':
          [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.5, 'triangle', 0.14));
          break;
        case 'lose':
          tone(220, 0, 0.6, 'sawtooth', 0.12, 70);
          burst(0, 0.7, 0.18, 'lowpass', 1200, 180);
          break;
        default:
          break;
      }
    }

    return { play, ensure };
  }

  window.TW = window.TW || {};
  window.TW.createAudio = createAudio;
})();
