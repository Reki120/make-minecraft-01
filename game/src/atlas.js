// All of the game's art is drawn here, at load, on 2D canvases: a 4x4 atlas of 16x16 pixel tiles
// (loam, slate, amber sand, timber, frond, lantern crystal, rime glass, cloudstone, anchor rock,
// frost and ember), a scrolling water surface and the soft glows used for shards and the sun.
// No image files, no network: every colour below is the game's own.
(function () {
  'use strict';

  const TILE = 64;
  const PX = 4;
  const SIZE = TILE * 4;

  function tilePainter(seed) {
    let a = seed >>> 0 || 7;
    return function rand() {
      a = (a * 1664525 + 1013904223) >>> 0;
      return a / 4294967296;
    };
  }

  function makeAtlas() {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d');

    function tile(tileIndex, paint) {
      const col = tileIndex % 4;
      const row = Math.floor(tileIndex / 4);
      ctx.save();
      ctx.translate(col * TILE, row * TILE);
      ctx.beginPath();
      ctx.rect(0, 0, TILE, TILE);
      ctx.clip();
      paint(tilePainter(tileIndex * 977 + 31), (x, y, w, h, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(x * PX, y * PX, (w || 1) * PX, (h || 1) * PX);
      });
      ctx.restore();
    }

    // 0 loam, top: clipped turf with moss and small stones.
    tile(0, (rand, px) => {
      px(0, 0, 16, 16, '#4a733b');
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const r = rand();
          if (r < 0.16) px(x, y, 1, 1, '#5d8a45');
          else if (r < 0.28) px(x, y, 1, 1, '#3c5f31');
          else if (r < 0.31) px(x, y, 1, 1, '#8baa55');
        }
      }
      for (let i = 0; i < 5; i += 1) px(Math.floor(rand() * 15), Math.floor(rand() * 15), 2, 1, '#334f2b');
    });

    // 1 loam, side: a turf cap over packed earth.
    tile(1, (rand, px) => {
      px(0, 0, 16, 16, '#6a4831');
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const r = rand();
          if (r < 0.14) px(x, y, 1, 1, '#7d5739');
          else if (r < 0.24) px(x, y, 1, 1, '#563a27');
        }
      }
      for (let x = 0; x < 16; x += 1) {
        const depth = 3 + Math.floor(rand() * 3);
        for (let y = 0; y < depth; y += 1) px(x, y, 1, 1, y === depth - 1 ? '#3a5a2e' : '#4f7a3d');
      }
      for (let i = 0; i < 3; i += 1) px(Math.floor(rand() * 15), 7 + Math.floor(rand() * 8), 2, 1, '#8a6a4c');
    });

    // 2 slate: cool grey stone with a few cracks.
    tile(2, (rand, px) => {
      px(0, 0, 16, 16, '#6b6f7b');
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const r = rand();
          if (r < 0.17) px(x, y, 1, 1, '#7a7e8b');
          else if (r < 0.32) px(x, y, 1, 1, '#5b5f6b');
        }
      }
      let x = 2 + Math.floor(rand() * 8);
      for (let y = 2; y < 14; y += 1) {
        px(x, y, 1, 1, '#4b4f5a');
        if (rand() < 0.45) x = Math.max(0, Math.min(15, x + (rand() < 0.5 ? -1 : 1)));
      }
    });

    // 3 amber sand: warm grains with wind ripples.
    tile(3, (rand, px) => {
      px(0, 0, 16, 16, '#d3a05a');
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const r = rand();
          if (r < 0.18) px(x, y, 1, 1, '#e4b873');
          else if (r < 0.32) px(x, y, 1, 1, '#bd8a49');
        }
      }
      for (let y = 1; y < 16; y += 5) for (let x = 0; x < 16; x += 1) if ((x + y) % 7 < 4) px(x, y, 1, 1, '#c4934f');
    });

    // 4 timber, top: growth rings.
    tile(4, (rand, px) => {
      px(0, 0, 16, 16, '#b08754');
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
          if (d < 2.2) px(x, y, 1, 1, '#7c5a33');
          else if (d < 3.4) px(x, y, 1, 1, '#9c7341');
          else if (d < 4.6) px(x, y, 1, 1, '#c1945f');
          else if (rand() < 0.2) px(x, y, 1, 1, '#a37a48');
        }
      }
    });

    // 5 timber, side: bark and long grain.
    tile(5, (rand, px) => {
      px(0, 0, 16, 16, '#7a5738');
      for (let x = 0; x < 16; x += 1) {
        const shade = rand() < 0.5 ? '#6b4a2f' : '#85603d';
        px(x, 0, 1, 16, shade);
        for (let y = 0; y < 16; y += 1) if (rand() < 0.16) px(x, y, 1, 1, '#593c26');
      }
      for (let i = 0; i < 3; i += 1) px(2 + Math.floor(rand() * 12), Math.floor(rand() * 13), 1, 3, '#4e3421');
    });

    // 6 frond: broad teal leaves with dark gaps.
    tile(6, (rand, px) => {
      px(0, 0, 16, 16, '#2c5a49');
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const r = rand();
          if (r < 0.42) px(x, y, 1, 1, '#3f7a5c');
          else if (r < 0.62) px(x, y, 1, 1, '#376b52');
          else if (r < 0.7) px(x, y, 1, 1, '#6ba368');
        }
      }
      for (let i = 0; i < 4; i += 1) {
        const x = Math.floor(rand() * 14);
        const y = Math.floor(rand() * 14);
        px(x, y, 3, 1, '#254b3d');
        px(x + 1, y + 1, 2, 1, '#2a5341');
      }
    });

    // 7 lantern stone: dark rock split by warm crystal.
    tile(7, (rand, px) => {
      px(0, 0, 16, 16, '#39303f');
      for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) if (rand() < 0.28) px(x, y, 1, 1, '#2b2431');
      px(4, 5, 8, 6, '#c98a3c');
      px(5, 4, 6, 8, '#c98a3c');
      px(5, 6, 6, 4, '#ffd277');
      px(6, 5, 4, 6, '#ffd277');
      px(7, 7, 2, 2, '#fff4c4');
      px(3, 9, 2, 2, '#e8a94e');
      px(11, 4, 2, 2, '#e8a94e');
    });

    // 8 rime glass: pale blue panes with a highlight.
    tile(8, (rand, px) => {
      px(0, 0, 16, 16, '#a9d8e8');
      for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) if (rand() < 0.18) px(x, y, 1, 1, '#bfe7f3');
      for (let x = 0; x < 16; x += 1) {
        px(x, 0, 1, 1, '#d6f1f8');
        px(x, 15, 1, 1, '#7db4c9');
      }
      for (let y = 0; y < 16; y += 1) {
        px(0, y, 1, 1, '#cdecf6');
        px(15, y, 1, 1, '#7db4c9');
      }
      for (let i = 0; i < 6; i += 1) px(3 + i, 11 - i, 1, 1, '#eefaff');
      for (let i = 0; i < 4; i += 1) px(9 + i, 13 - i, 1, 1, '#eefaff');
    });

    // 9 cloudstone: pale puffs, soft grey underbelly.
    tile(9, (rand, px) => {
      px(0, 0, 16, 16, '#dde7ec');
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const r = rand();
          if (r < 0.2) px(x, y, 1, 1, '#f4f8fa');
          else if (r < 0.4) px(x, y, 1, 1, '#c9d8e0');
        }
      }
      for (let i = 0; i < 7; i += 1) px(Math.floor(rand() * 13), 9 + Math.floor(rand() * 7), 2 + Math.floor(rand() * 3), 1, '#b7c8d3');
    });

    // 10 anchor rock: near-black stone with violet flecks; never breaks.
    tile(10, (rand, px) => {
      px(0, 0, 16, 16, '#241f2e');
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const r = rand();
          if (r < 0.16) px(x, y, 1, 1, '#332b42');
          else if (r < 0.2) px(x, y, 1, 1, '#6c558f');
        }
      }
      for (let i = 0; i < 4; i += 1) px(Math.floor(rand() * 14), Math.floor(rand() * 14), 2, 1, '#171320');
    });

    // 11 frost: pale cyan with hairline cracks.
    tile(11, (rand, px) => {
      px(0, 0, 16, 16, '#b9dce8');
      for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) {
        const r = rand();
        if (r < 0.2) px(x, y, 1, 1, '#d6f0f7');
        else if (r < 0.34) px(x, y, 1, 1, '#96c0d2');
      }
      for (let i = 0; i < 3; i += 1) {
        let x = Math.floor(rand() * 16);
        let y = Math.floor(rand() * 16);
        for (let s = 0; s < 9; s += 1) {
          px(x, y, 1, 1, '#7ba7bd');
          x = Math.max(0, Math.min(15, x + (rand() < 0.6 ? 1 : -1)));
          y = Math.max(0, Math.min(15, y + (rand() < 0.5 ? 1 : 0)));
        }
      }
    });

    // 12 ember: cracked dark rock over a glowing magenta fire. A touch ends the run.
    tile(12, (rand, px) => {
      px(0, 0, 16, 16, '#2b1a24');
      for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) if (rand() < 0.3) px(x, y, 1, 1, '#1d1119');
      const veins = [
        [1, 12, 4, 3], [5, 14, 3, 2], [3, 8, 2, 5], [7, 9, 5, 2],
        [9, 3, 2, 5], [12, 7, 3, 2], [6, 5, 2, 2], [13, 12, 2, 3],
      ];
      for (const [x, y, w, h] of veins) {
        px(x, y, w, h, '#a8312c');
        px(x + 0.25, y + 0.25, Math.max(1, w - 1), Math.max(1, h - 1), '#ff6a3d');
        px(x + 1, y + 1, 1, 1, '#ffd166');
      }
    });

    // 13 water: a fallback tile; the live water uses its own scrolling texture.
    tile(13, (rand, px) => {
      px(0, 0, 16, 16, '#2f6f9a');
      for (let y = 0; y < 16; y += 1) {
        for (let x = 0; x < 16; x += 1) {
          const r = rand();
          if (r < 0.16) px(x, y, 1, 1, '#3b82ad');
          else if (r < 0.3) px(x, y, 1, 1, '#276184');
        }
      }
      for (let y = 2; y < 16; y += 4) for (let x = 0; x < 16; x += 1) if ((x + y) % 9 < 4) px(x, y, 1, 1, '#6fb2cf');
    });

    // 14 loam underside / 15 spare: a darker turf for the world's lower skin.
    tile(14, (rand, px) => {
      px(0, 0, 16, 16, '#3b5c30');
      for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) if (rand() < 0.35) px(x, y, 1, 1, '#4a7039');
    });
    tile(15, (rand, px) => {
      px(0, 0, 16, 16, '#8f97a4');
      for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) if (rand() < 0.3) px(x, y, 1, 1, '#aab2bd');
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 4;

    /** The atlas rectangle of a tile in 0..1 UV space (y flipped for three's UV origin). */
    function uv(tileIndex) {
      const col = tileIndex % 4;
      const row = Math.floor(tileIndex / 4);
      const inset = 0.6 / SIZE;
      const u0 = (col * TILE) / SIZE + inset;
      const u1 = ((col + 1) * TILE) / SIZE - inset;
      const v0 = 1 - ((row + 1) * TILE) / SIZE + inset;
      const v1 = 1 - (row * TILE) / SIZE - inset;
      return [u0, v0, u1, v1];
    }

    /** A tile as a data URL, for the hotbar's little block portraits. */
    function tileDataURL(tileIndex) {
      const col = tileIndex % 4;
      const row = Math.floor(tileIndex / 4);
      const out = document.createElement('canvas');
      out.width = TILE;
      out.height = TILE;
      const octx = out.getContext('2d');
      octx.imageSmoothingEnabled = false;
      octx.drawImage(canvas, col * TILE, row * TILE, TILE, TILE, 0, 0, TILE, TILE);
      return out.toDataURL('image/png');
    }

    return { texture, uv, tileDataURL, canvas };
  }

  /** The water surface: stacked wave lines that scroll over the blocks. */
  function makeWaterTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#2c6c96';
    ctx.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 8) {
      ctx.fillStyle = 'rgba(140, 205, 226, 0.16)';
      ctx.fillRect(0, y, 64, 3);
    }
    for (let i = 0; i < 14; i += 1) {
      ctx.fillStyle = 'rgba(184, 232, 244, 0.28)';
      ctx.fillRect((i * 19) % 64, (i * 11) % 64, 6, 1);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestMipmapLinearFilter;
    texture.encoding = THREE.sRGBEncoding;
    return texture;
  }

  /** A soft round glow, white at the centre, for shards and the sun. */
  function makeGlow() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.32, 'rgba(255,236,180,0.7)');
    g.addColorStop(0.7, 'rgba(255,190,90,0.16)');
    g.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    return texture;
  }

  window.TW = window.TW || {};
  window.TW.makeAtlas = makeAtlas;
  window.TW.makeWaterTexture = makeWaterTexture;
  window.TW.makeGlow = makeGlow;
})();
