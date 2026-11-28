// Small deterministic helpers: mulberry32 for sequences, and value noise (with fbm) for the
// rolling ground, the island rims and the sky's cloud bands. Nothing here is random in the
// browser's sense twice: one seed always gives one world.
(function () {
  'use strict';

  function createRandom(seed) {
    let a = seed >>> 0 || 1;
    return function random() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** A 2D value-noise field on integer lattices, smooth-interpolated, output 0..1. */
  function createNoise(seed) {
    const h = (x, y) => {
      let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2246822519);
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
    const fade = (t) => t * t * (3 - 2 * t);
    const lerp = (a, b, t) => a + (b - a) * t;

    function noise2(x, y) {
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const fx = fade(x - x0);
      const fy = fade(y - y0);
      const a = h(x0, y0);
      const b = h(x0 + 1, y0);
      const c = h(x0, y0 + 1);
      const d = h(x0 + 1, y0 + 1);
      return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
    }

    function fbm2(x, y, octaves) {
      let sum = 0;
      let amp = 1;
      let norm = 0;
      let fx = x;
      let fy = y;
      for (let i = 0; i < octaves; i += 1) {
        sum += noise2(fx, fy) * amp;
        norm += amp;
        amp *= 0.5;
        fx *= 2.03;
        fy *= 2.03;
      }
      return sum / norm;
    }

    return { noise2, fbm2 };
  }

  window.TW = window.TW || {};
  window.TW.createRandom = createRandom;
  window.TW.createNoise = createNoise;
})();
