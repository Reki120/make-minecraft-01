// The rules of a run. Gravity points up or down and turns over on a clock; the walker, the loose
// sand and every death follow that one sign. Shards gathered raise the score, ember and the void
// end the run, and the world keeps its day going underneath all of it.
(function () {
  'use strict';

  const { WORLD, B, BLOCKS, HOTBAR, PHYSICS, RULES } = window.TW;

  function createGame(seed) {
    const world = window.TW.createWorld();
    const player = window.TW.createPlayer(world);
    const events = [];
    const game = {
      world, player, events,
      run: null,
      target: null,
      spawn: { x: 48, y: 40, z: 48 },
    };
    game.run = baseRun();


    function baseRun() {
      return {
        mode: 'title',
        time: 0,
        worldTime: RULES.dayLength * 0.2,
        shards: 0,
        goal: RULES.goal,
        flipIn: RULES.firstFlip,
        up: false,
        flips: 0,
        slot: 0,
        toast: '',
        toastTime: 0,
        shake: 0,
        flash: 0,
        exposed: false,
        reason: '',
        mineTimer: 0,
        placeTimer: 0,
        rebuilds: 0,
      };
    }

    function reset(newSeed) {
      const spawn = world.generate(newSeed);
      game.spawn = spawn;
      player.teleport(spawn.x, spawn.y, spawn.z);
      player.yaw = Math.PI * 0.25;
      player.pitch = -0.1;
      Object.assign(game.run, baseRun());
      game.target = null;
      player.unstick();
      return spawn;
    }

    function gravityDir() {
      return game.run.up ? 1 : -1;
    }

    function toast(message, seconds = 2.6) {
      game.run.toast = message;
      game.run.toastTime = seconds;
    }

    function flip() {
      const run = game.run;
      run.up = !run.up;
      run.flips += 1;
      run.flipIn = RULES.flipEvery;
      run.flash = 1;
      run.shake = 1;
      run.exposed = false;
      player.onGround = false;
      player.vel.y = 0;
      world.wakeAllLoose();
      events.push('flip');
      toast(run.up ? 'THE SKY PULLS UP' : 'THE GROUND PULLS DOWN', 3.4);
    }

    function start() {
      const run = game.run;
      run.mode = 'play';
      run.time = 0;
      run.shards = 0;
      run.flipIn = RULES.firstFlip;
      run.up = false;
      run.flips = 0;
      run.slot = 0;
      run.toast = 'Gather 12 shards. When the turn comes, find a roof.';
      run.toastTime = 5;
      run.mineTimer = 0;
      run.placeTimer = 0;
      run.shake = 0;
      run.flash = 0;
      events.push('start');
    }

    function die(reason) {
      const run = game.run;
      if (run.mode !== 'play') return;
      run.mode = 'lost';
      run.reason = reason;
      events.push('lose');
    }

    function win() {
      const run = game.run;
      if (run.mode !== 'play') return;
      run.mode = 'won';
      run.reason = 'Dawnbreak';
      events.push('win');
    }

    function tryMine() {
      const hit = game.target;
      if (!hit) return;
      const id = world.dig(hit.x, hit.y, hit.z);
      if (id === 0) return;
      game.run.mineTimer = RULES.mineCooldown;
      events.push('mine');
      if (id === B.EMBER) {
        toast('Ember splits under the pick. Step back.', 2);
      }
    }

    function tryPlace() {
      const hit = game.target;
      if (!hit) return;
      const x = hit.x + hit.nx;
      const y = hit.y + hit.ny;
      const z = hit.z + hit.nz;
      if (!world.inside(x, y, z)) return;
      const slot = game.run.slot;
      const id = HOTBAR[slot];
      if (!player.boxFreeAt(x, y, z, id)) return;
      if (!world.place(x, y, z, id)) return;
      game.run.placeTimer = RULES.placeCooldown;
      events.push('place');
    }

    /** One tick of a run (or of the title's slow camera drift). */
    function update(dt, controls) {
      const run = game.run;
      run.worldTime += dt;
      run.shake = Math.max(0, run.shake - dt * 1.4);
      if (run.toastTime > 0) run.toastTime = Math.max(0, run.toastTime - dt);
      if (run.flipIn > 0) run.flipIn = Math.max(0, run.flipIn);
      run.mineTimer = Math.max(0, run.mineTimer - dt);
      run.placeTimer = Math.max(0, run.placeTimer - dt);

      if (run.mode === 'title') {
        player.yaw += dt * 0.035;
        player.pitch = -0.08 + Math.sin(run.worldTime * 0.3) * 0.03;
        game.target = null;
        return;
      }
      if (run.mode !== 'play') {
        game.target = null;
        return;
      }

      run.time += dt;
      run.flipIn -= dt;
      if (run.flipIn <= 0) flip();

      player.update(dt, controls, gravityDir());
      world.settle(dt, gravityDir());

      game.target = player.raycast();
      if (controls.mine && run.mineTimer <= 0) tryMine();
      if (controls.place && run.placeTimer <= 0) tryPlace();

      const got = world.collectShards(player.pos.x, player.pos.y + 0.9, player.pos.z, 1.6);
      if (got > 0) {
        run.shards = Math.min(run.goal, run.shards + got);
        events.push('pickup');
        if (run.shards >= run.goal) win();
        else toast(`Shard ${run.shards} of ${run.goal}`, 2.2);
      }

      if (player.touching(B.EMBER)) {
        die('The ember caught you. Its heat ends the run.');
        return;
      }
      const p = player.pos;
      if (p.y > WORLD.voidAbove) {
        die('You fell up into the open sky and kept going. Nothing was overhead.');
        return;
      }
      if (p.y < WORLD.voidBelow) {
        die('You fell out of the world. Keep to the stone.');
        return;
      }
      if (p.x < -3 || p.x > WORLD.sx + 3 || p.z < -3 || p.z > WORLD.sz + 3) {
        die('You walked off the edge of the world.');
        return;
      }

      // Is there a roof for the next tumble? The HUD warns during the last seconds.
      run.exposed = !run.up && !world.hasCover(p.x, p.y + PHYSICS.height, p.z, 1, 24);
    }

    function setSlot(slot) {
      if (slot >= 0 && slot < HOTBAR.length) game.run.slot = slot;
    }

    function blockAt(hit) {
      return hit ? BLOCKS[hit.id] : null;
    }

    reset(seed);
    return {
      world, player, events,
      run: game.run,
      get target() { return game.target; },
      set target(value) { game.target = value; },
      get spawn() { return game.spawn; },
      reset, start, update, flip, die, win, setSlot, blockAt, gravityDir,
    };
  }

  window.TW = window.TW || {};
  window.TW.createGame = createGame;
})();
