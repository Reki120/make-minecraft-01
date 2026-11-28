// Every number and every block of Tumblewell in one place. The world is a 96 x 64 x 96 block
// volume split into 16-wide columns; the sea sits at y 26 and the floating sky islands hang
// between y 44 and y 58. Blocks are plain byte ids; the hotbar is the order below.
(function () {
  'use strict';

  const WORLD = {
    sx: 96,
    sy: 64,
    sz: 96,
    chunk: 16,
    sea: 26,
    // Above this height, or off the edge of the volume, is the void.
    voidAbove: 86,
    voidBelow: -18,
  };

  const B = {
    AIR: 0,
    LOAM: 1,
    SLATE: 2,
    SAND: 3,
    WOOD: 4,
    FROND: 5,
    LANTERN: 6,
    GLASS: 7,
    CLOUD: 8,
    FROST: 9,
    WATER: 10,
    ANCHOR: 11,
    EMBER: 12,
  };

  // tiles: [top, side, bottom] atlas slots. `solid` blocks collide, `loose` blocks fall the way
  // gravity points, `unbreakable` blocks refuse the pick, `deadly` blocks end the run.
  const BLOCKS = [
    { id: 0, name: 'Air', tiles: [0, 0, 0], solid: false },
    { id: 1, name: 'Loam', tiles: [0, 1, 1], solid: true },
    { id: 2, name: 'Slate', tiles: [2, 2, 2], solid: true },
    { id: 3, name: 'Amber Sand', tiles: [3, 3, 3], solid: true, loose: true },
    { id: 4, name: 'Timber', tiles: [4, 5, 4], solid: true },
    { id: 5, name: 'Frond', tiles: [6, 6, 6], solid: true },
    { id: 6, name: 'Lantern Stone', tiles: [7, 7, 7], solid: true },
    { id: 7, name: 'Rime Glass', tiles: [8, 8, 8], solid: true },
    { id: 8, name: 'Cloudstone', tiles: [9, 9, 9], solid: true },
    { id: 9, name: 'Frost', tiles: [11, 11, 11], solid: true },
    { id: 10, name: 'Water', tiles: [13, 13, 13], solid: false, liquid: true },
    { id: 11, name: 'Anchor Rock', tiles: [10, 10, 10], solid: true, unbreakable: true },
    { id: 12, name: 'Ember', tiles: [12, 12, 12], solid: true, deadly: true },
  ];

  const HOTBAR = [B.LOAM, B.SLATE, B.SAND, B.WOOD, B.FROND, B.LANTERN, B.GLASS, B.CLOUD];

  const PHYSICS = {
    gravity: 27,
    jump: 9.0,
    walk: 5.0,
    sprint: 7.2,
    accel: 44,
    drag: 11,
    terminal: 34,
    halfWidth: 0.31,
    height: 1.8,
    eye: 1.62,
    reach: 6.5,
    stepUp: 1.02,
    mouse: 0.0022,
  };

  const RULES = {
    goal: 12,
    // The turn: gravity reverses every 60 seconds of play.
    firstFlip: 60,
    flipEvery: 60,
    mineCooldown: 0.17,
    placeCooldown: 0.2,
    dayLength: 190,
    seed: 20261128,
  };

  const COLORS = {
    daySky: 0x8fc6d9,
    duskSky: 0xd98c63,
    nightSky: 0x0a1220,
    deepFog: 0x0a1220,
    sun: 0xfff2c8,
    moon: 0xbcd2ff,
  };

  window.TW = window.TW || {};
  window.TW.WORLD = WORLD;
  window.TW.B = B;
  window.TW.BLOCKS = BLOCKS;
  window.TW.HOTBAR = HOTBAR;
  window.TW.PHYSICS = PHYSICS;
  window.TW.RULES = RULES;
  window.TW.COLORS = COLORS;
})();
