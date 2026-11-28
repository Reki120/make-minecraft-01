// The staged scenes behind ?shot=start|play|build|end&seed=N. Each one starts a fresh world from the
// seed and sets the real game state the way play would leave it: the twist engaged with sand in the
// air, a little tower built block by block, a run ended in an ember hollow. Same seed, same frame.
(function () {
  'use strict';

  const { B, WORLD } = window.TW;
  const noInput = { forward: 0, strafe: 0, jump: false, sprint: false, mine: false, place: false };

  function aim(player, tx, ty, tz) {
    const eye = player.eye();
    const dx = tx - eye.x;
    const dy = ty - eye.y;
    const dz = tz - eye.z;
    player.yaw = Math.atan2(-dx, -dz);
    player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }

  function hold(game, seconds) {
    for (let t = 0; t < seconds; t += 1 / 60) game.update(1 / 60, noInput);
  }

  function largestIsland(world) {
    let best = null;
    for (const island of world.islands) if (best === null || island.radius > best.radius) best = island;
    return best;
  }

  function findEmber(world) {
    let best = null;
    for (let y = 0; y < 12 && best === null; y += 1) {
      for (let z = 0; z < world.sz && best === null; z += 1) {
        for (let x = 0; x < world.sx; x += 1) {
          if (world.get(x, y, z) === B.EMBER) {
            best = { x, y, z };
            break;
          }
        }
      }
    }
    return best;
  }

  /** A cleared stone terrace with a lantern tower and a glass-railed bridge: a hand-built scene. */
  function buildSite(world, cx, cz) {
    const h = world.surfaceAt(cx, cz);
    const r = 4;
    for (let dz = -r - 3; dz <= r + 3; dz += 1) {
      for (let dx = -r - 3; dx <= r + 3; dx += 1) {
        const x = cx + dx;
        const z = cz + dz;
        // Keep a clear sightline to the terrace from the camera, then lay the terrace itself.
        for (let y = h + 1; y <= h + 9; y += 1) world.set(x, y, z, B.AIR);
        if (Math.abs(dx) <= r && Math.abs(dz) <= r) {
          world.set(x, h, z, B.SLATE);
          for (let y = h - 1; y >= h - 5; y -= 1) if (!world.isSolid(x, y, z)) world.set(x, y, z, B.SLATE);
        }
        world.markDirty(x, z);
      }
    }
    // Tower: four courses of slate, loam, slate and timber, capped with a lantern and panes.
    const palette = [B.SLATE, B.LOAM, B.SLATE, B.WOOD];
    for (let i = 0; i < 4; i += 1) {
      for (let dz = 0; dz < 2; dz += 1) {
        for (let dx = 0; dx < 2; dx += 1) world.set(cx + 1 + dx, h + 1 + i, cz + 1 + dz, palette[i]);
      }
    }
    world.set(cx + 1, h + 5, cz + 1, B.LANTERN);
    world.set(cx + 2, h + 5, cz + 2, B.GLASS);
    world.set(cx + 2, h + 5, cz + 1, B.SAND);
    world.set(cx + 1, h + 5, cz + 2, B.CLOUD);
    // A bridge reaching toward the camera, with rime glass rails.
    for (let i = 0; i < 4; i += 1) {
      world.set(cx - 1 - i, h + 1, cz, B.SLATE);
      if (i % 2 === 0) world.set(cx - 1 - i, h + 2, cz, B.GLASS);
    }
    // A dug stair beside the terrace: the quarry the stone came from.
    for (let i = 0; i < 3; i += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let y = h - i; y <= h + 1; y += 1) world.set(cx + 5, y, cz + dz, B.AIR);
      }
      world.set(cx + 5, h - i - 1, cz, B.SLATE);
    }
    world.markDirty(cx + 5, cz);
    world.markDirty(cx + 2, cz + 2);
    return h;
  }

  /**
   * Set `game` to the named scene and return the best time the HUD should show (0 for none).
   * `renderer` is rebuilt after the edits so the camera sees the staged world.
   */
  function stageShot(name, game, renderer, seed, bestTime) {
    game.reset(seed);
    const run = game.run;
    run.worldTime = window.TW.RULES.dayLength * 0.2;

    if (name === 'start' || name === 'title') {
      run.mode = 'title';
      run.worldTime = window.TW.RULES.dayLength * 0.42;
      const spawn = game.spawn;
      game.player.teleport(spawn.x, spawn.y + 0.1, spawn.z);
      // Look toward the nearest lake, so the title sits over water and sky rather than a wall.
      let lake = null;
      for (let r = 6; r <= 46 && lake === null; r += 4) {
        for (let a = 0; a < 32 && lake === null; a += 1) {
          const ang = (a / 32) * Math.PI * 2;
          const x = Math.round(spawn.x + Math.cos(ang) * r);
          const z = Math.round(spawn.z + Math.sin(ang) * r);
          if (game.world.isWater(x, WORLD.sea, z) && game.world.isWater(x, WORLD.sea - 1, z)) lake = { x, z }; break;
        }
      }
      if (lake) {
        aim(game.player, lake.x + 0.5, WORLD.sea, lake.z + 0.5);
        game.player.pitch += 0.04;
      } else {
        game.player.pitch = 0.01;
      }
      renderer.rebuildWorld();
      return bestTime || 0;
    }

    if (name === 'play') {
      const island = largestIsland(game.world);
      const spawn = game.spawn;
      run.mode = 'play';
      run.up = true;
      run.flips = 1;
      run.flipIn = 19;
      run.shards = 5;
      run.toast = 'THE SKY PULLS UP';
      run.toastTime = 2.4;
      // Caught in the open when the turn came: the walker is already on the way up, looking out
      // over the islands that now hang overhead.
      game.player.teleport(spawn.x - 1, spawn.y + 9, spawn.z - 1);
      game.world.wakeAllLoose();
      hold(game, 0.5);
      const target = island || { cx: WORLD.sx / 2, cz: WORLD.sz / 2, cy: 48 };
      aim(game.player, target.cx, game.player.pos.y + 1.2, target.cz);
      game.player.pitch -= 0.02;
      game.target = game.player.raycast();
      if (window.__shotDebug) window.__shotDebug.play = { island };
      renderer.rebuildWorld();
      return bestTime || 0;
    }

    if (name === 'build') {
      run.mode = 'play';
      run.shards = 6;
      run.flipIn = 34;
      run.slot = 5;
      const spawn = game.spawn;
      const cx = Math.floor(spawn.x) + 2;
      const cz = Math.floor(spawn.z) + 2;
      const h = buildSite(game.world, cx, cz);
      renderer.rebuildWorld();
      hold(game, 0.15);
      game.player.teleport(cx - 6.5, h + 1.05, cz - 6.5);
      aim(game.player, cx + 1, h + 3.6, cz + 1);
      game.target = game.player.raycast();
      renderer.rebuildWorld();
      return bestTime || 0;
    }

    // 'end' (any other name): the run is over in an ember hollow.
    run.mode = 'lost';
    run.shards = 7;
    run.time = 138;
    run.flips = 2;
    run.reason = 'The ember caught you. Its heat ends the run.';
    const ember = findEmber(game.world);
    if (ember) {
      game.player.teleport(ember.x + 0.5, ember.y + 1.4, ember.z + 2.5);
      aim(game.player, ember.x + 0.5, ember.y, ember.z + 0.5);
    }
    renderer.rebuildWorld();
    return bestTime || 0;
  }

  window.TW = window.TW || {};
  window.TW.stageShot = stageShot;
})();